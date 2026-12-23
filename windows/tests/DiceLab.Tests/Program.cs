// Tests for the Windows app's shared code (the same files the app compiles).
//   dotnet run -- <dice-lab root> <vectors dir from tests/make_vectors.js>
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using DiceLab;

int failures = 0, passes = 0;
void Ok(bool c, string m) { if (c) passes++; else { failures++; Console.WriteLine("FAIL " + m); } }
void Show(bool c, string m) { Ok(c, m); if (c) Console.WriteLine("PASS " + m); }

if (args.Length == 2 && args[0] == "--check")
{
    // Checks one update file exactly as the Windows app would, with the app's real key.
    try
    {
        var r = UpdateVerifier.Verify(File.ReadAllBytes(args[1]), LabFiles.StrictBase64(UpdateKey.PublicKeyBase64)!);
        Console.WriteLine($"ACCEPTED by the Windows app's checker: update #{r.Sequence}, Lab {r.LabVersion}" +
                          (r.Sequence > WebAssets.Sequence ? "" : $" (but not newer than the built-in Lab #{WebAssets.Sequence})"));
        return r.Sequence > WebAssets.Sequence ? 0 : 1;
    }
    catch (UpdateRefused e) { Console.WriteLine("REFUSED by the Windows app's checker: " + e.Message); return 1; }
}
var root = Path.GetFullPath(args[0]);
var vecDir = Path.GetFullPath(args[1]);
byte[] Hex(string h) => Convert.FromHexString(h);
var realKey = LabFiles.StrictBase64(UpdateKey.PublicKeyBase64)!;
var testKey = LabFiles.StrictBase64(File.ReadAllText(Path.Combine(vecDir, "test-key.txt")).Trim())!;

// ---- built-in Lab ----
var builtIn = LabFiles.BuiltIn;
Show(builtIn != null, "built-in Lab passes its SHA-256 checks");
Show(builtIn!.Files.Count == 3 && builtIn.Sequence == WebAssets.Sequence, "built-in Lab holds the three files, update #" + builtIn.Sequence);
foreach (var name in new[] { "index.html", "engine.js", "lab.js" })
    Show(builtIn.Files["/" + name].Data.SequenceEqual(File.ReadAllBytes(Path.Combine(root, "macos", "build-web", name))),
         "built-in /" + name + " is byte-identical to the Mac app's tested build");
var swiftKey = File.ReadAllText(Path.Combine(root, "macos", "DiceLab", "Sources", "UpdateKey.swift"));
Show(swiftKey.Contains("\"" + UpdateKey.PublicKeyBase64 + "\""), "update key is the same one the Mac app trusts");
Show(WebAssets.ContentSecurityPolicy.Contains("connect-src 'none'") && WebAssets.ContentSecurityPolicy.Contains("default-src 'none'"),
     "page rules block network requests");

// ---- Ed25519 against Node/OpenSSL ----
var vectors = JsonDocument.Parse(File.ReadAllText(Path.Combine(vecDir, "ed25519.json"))).RootElement;
int vCount = 0, vValid = 0, vInvalid = 0;
var sw = Stopwatch.StartNew();
foreach (var v in vectors.EnumerateArray())
{
    bool expected = v.GetProperty("valid").GetBoolean();
    bool got = Ed25519.Verify(Hex(v.GetProperty("pub").GetString()!), Hex(v.GetProperty("msg").GetString()!), Hex(v.GetProperty("sig").GetString()!));
    Ok(got == expected, "Ed25519 vector (" + v.GetProperty("note").GetString() + ") expected " + expected);
    vCount++; if (expected) vValid++; else vInvalid++;
}
Show(true, $"Ed25519: {vCount} vectors agree with OpenSSL ({vValid} valid, {vInvalid} invalid), {sw.ElapsedMilliseconds / Math.Max(1, vCount)} ms each");

// ---- real signed update files, if any are in macos/updates (DiceLabs-update-<n>.dicelab) ----
var updDir = Path.Combine(root, "macos", "updates");
var updFiles = Directory.Exists(updDir)
    ? Directory.GetFiles(updDir, "*.dicelab").OrderBy(p => p, StringComparer.Ordinal).ToArray()
    : Array.Empty<string>();
if (updFiles.Length == 0) Console.WriteLine("  (no update files in macos/updates; real-file checks skipped)");
foreach (var path in updFiles)
{
    var fileName = Path.GetFileName(path);
    var m = System.Text.RegularExpressions.Regex.Match(fileName, @"-update-(\d+)\.dicelab$");
    int seqWant = m.Success ? int.Parse(m.Groups[1].Value) : -1;
    var bytes = File.ReadAllBytes(path);
    LabContent? u = null;
    try { u = UpdateVerifier.Verify(bytes, realKey); } catch (UpdateRefused e) { Console.WriteLine("  refused: " + e.Message); }
    Show(u != null, "signed update " + fileName + " passes every check in the Windows checker");
    if (u == null) continue;
    Show(u.Sequence == seqWant && u.FromUpdate, fileName + " reads as update number " + seqWant + ", Lab " + u.LabVersion);
    if (u.Sequence == builtIn.Sequence)
        foreach (var (p, f) in u.Files)
            Show(f.Data.SequenceEqual(builtIn.Files[p].Data) && f.MimeType == builtIn.Files[p].MimeType, fileName + " " + p + " matches the built-in file and content type");
}
if (updFiles.Length > 0)
{
    var realFile = File.ReadAllBytes(updFiles[0]);
    var t = (byte[])realFile.Clone();
    var s = System.Text.Encoding.UTF8.GetString(t);
    var idx = s.IndexOf("\"signature\":\"", StringComparison.Ordinal) + 20;
    var chars = s.ToCharArray(); chars[idx] = chars[idx] == 'A' ? 'B' : 'A';
    bool refused = false;
    try { UpdateVerifier.Verify(System.Text.Encoding.UTF8.GetBytes(chars), realKey); } catch (UpdateRefused) { refused = true; }
    Show(refused, "a real update with one signature character changed is refused");
    refused = false;
    try { UpdateVerifier.Verify(realFile, testKey); } catch (UpdateRefused) { refused = true; }
    Show(refused, "a real update is refused when checked against a different key");
}

// ---- tampered and odd files ----
var cases = JsonDocument.Parse(File.ReadAllText(Path.Combine(vecDir, "cases.json"))).RootElement;
foreach (var c in cases.EnumerateArray())
{
    var name = c.GetProperty("name").GetString()!;
    bool accept = c.GetProperty("expect").GetString() == "accept";
    string result;
    try { var r = UpdateVerifier.Verify(File.ReadAllBytes(Path.Combine(vecDir, "updates", name + ".dicelab")), testKey); result = "accepted #" + r.Sequence; }
    catch (UpdateRefused e) { result = "refused: " + e.Message; }
    Show(accept == result.StartsWith("accepted"), (accept ? "accepted: " : "refused: ") + name + " -> " + result);
}

// ---- which Lab is in use, across launches ----
var dir = Path.Combine(Path.GetTempPath(), "dicelab-store-test-" + Guid.NewGuid().ToString("N"));
try
{
    LabContent Load(string n) => UpdateVerifier.Verify(File.ReadAllBytes(Path.Combine(vecDir, "updates", n + ".dicelab")), testKey);
    var store = new ContentStore(dir, testKey);
    Show(store.Active == builtIn && store.HighestInstalled == 0 && store.LaunchNotice == null, "fresh start uses the built-in Lab");
    Show(store.MinimumAllowed == builtIn.Sequence + 1, "fresh start accepts updates above the built-in number");
    var u7 = Load("good");
    store.Install(u7, File.ReadAllBytes(Path.Combine(vecDir, "updates", "good.dicelab")));
    Show(store.Active!.Sequence == 7 && store.HighestInstalled == 7, "installing update 7 switches to it and records 7");
    var relaunch = new ContentStore(dir, testKey);
    Show(relaunch.Active!.Sequence == 7 && relaunch.Active.FromUpdate && relaunch.LaunchNotice == null, "after a relaunch, update 7 is checked again and used");
    Show(relaunch.MinimumAllowed == 8, "with update 7 in use, only 8 or higher may be installed");
    relaunch.RevertToBuiltIn();
    Show(relaunch.Active == builtIn && relaunch.HighestInstalled == 7, "Use Built-in Lab goes back but keeps the no-going-back floor (7)");
    Show(relaunch.MinimumAllowed == 7, "after going back, update 7 may be installed again but 3 may not (minimum 7)");
    Show(new ContentStore(dir, testKey).Active == builtIn, "after going back and relaunching, the built-in Lab is used");
    // A saved update that fails its check at launch is removed, with a notice.
    store.Install(Load("good-seq-9"), File.ReadAllBytes(Path.Combine(vecDir, "updates", "good-seq-9.dicelab")));
    var saved = Path.Combine(dir, "installed-update.dicelab");
    var bytes = File.ReadAllBytes(saved); bytes[bytes.Length / 2] ^= 1; File.WriteAllBytes(saved, bytes);
    var tampered = new ContentStore(dir, testKey);
    Show(tampered.Active == builtIn && tampered.LaunchNotice != null && !File.Exists(saved), "a saved update changed on disk is refused at launch, removed, and the user is told");
    // A saved update whose key is not the app's key is refused too.
    store.Install(u7, File.ReadAllBytes(Path.Combine(vecDir, "updates", "good.dicelab")));
    Show(new ContentStore(dir, realKey).Active == builtIn, "a saved update signed with another key is refused at launch");
    // A saved update older than the floor is quietly removed.
    store.Install(Load("good-seq-3"), File.ReadAllBytes(Path.Combine(vecDir, "updates", "good-seq-3.dicelab")));
    var older = new ContentStore(dir, testKey);
    Show(older.Active == builtIn && !File.Exists(saved), "a saved update below the newest ever installed (9) is not used");
}
finally { try { Directory.Delete(dir, true); } catch (Exception) { } }

// ---- the page address check ----
Show(LabFiles.IsLabUri("dicelab://app/index.html", out var pth) && pth == "/index.html", "dicelab://app/index.html is the Lab");
Show(LabFiles.IsLabUri("DICELAB://APP/lab.js", out pth) && pth == "/lab.js", "scheme and host are case-insensitive");
foreach (var bad in new[] { "https://app/index.html", "dicelab://evil/index.html", "dicelab://user@app/index.html",
                            "dicelab://app:8080/index.html", "file:///C:/Windows/win.ini", "about:blank", "dicelab:app", "", "javascript:alert(1)" })
    Show(!LabFiles.IsLabUri(bad, out _), "not the Lab: " + (bad.Length == 0 ? "(empty)" : bad));

Console.WriteLine(failures == 0 ? $"\nall {passes} Windows checker tests passed" : $"\n{failures} FAILED, {passes} passed");
return failures == 0 ? 0 : 1;
