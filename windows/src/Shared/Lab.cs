// Lab content for the Windows app: the built-in Lab, signed update checking, and which Lab is in use.
// Same rules as the Mac app (macos/DiceLab/Sources/main.swift), so one .dicelab file serves both.
// Kept free of any Windows API so the tests can run it on any system.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace DiceLab;

public sealed record LoadedFile(string MimeType, byte[] Data);

public sealed record LabContent(IReadOnlyDictionary<string, LoadedFile> Files, int Sequence,
                                string LabVersion, string Created, bool FromUpdate);

public sealed class UpdateRefused : Exception
{
    public UpdateRefused(string reason) : base(reason) { }
}

public static class LabFiles
{
    public static string Sha256Hex(byte[] data) => Convert.ToHexString(SHA256.HashData(data)).ToLowerInvariant();

    /// Strict base64: no whitespace or other characters (like Swift's Data(base64Encoded:)).
    public static byte[]? StrictBase64(string? s)
    {
        if (s == null || s.Length % 4 != 0 || !Regex.IsMatch(s, @"^[A-Za-z0-9+/]*={0,2}\z")) return null;
        try { return Convert.FromBase64String(s); } catch (FormatException) { return null; }
    }

    /// True only for dicelab://app/... with no user, password or port; path is the file path asked for.
    public static bool IsLabUri(string? uri, out string path)
    {
        path = "";
        if (uri == null || !Uri.TryCreate(uri, UriKind.Absolute, out var u)) return false;
        if (!string.Equals(u.Scheme, "dicelab", StringComparison.OrdinalIgnoreCase)
            || !string.Equals(u.Host, "app", StringComparison.OrdinalIgnoreCase)
            || u.UserInfo.Length != 0 || !u.IsDefaultPort) return false;
        path = u.AbsolutePath;
        return true;
    }

    /// The Lab compiled into this program. null if any file fails its integrity check (fail closed).
    public static readonly LabContent? BuiltIn = LoadBuiltIn();

    static LabContent? LoadBuiltIn()
    {
        var output = new Dictionary<string, LoadedFile>(StringComparer.Ordinal);
        foreach (var (path, asset) in WebAssets.Files)
        {
            var data = StrictBase64(asset.Base64);
            if (data == null || Sha256Hex(data) != asset.Sha256) return null;
            output[path] = new LoadedFile(asset.MimeType, data);
        }
        return output.Count == 0 ? null
            : new LabContent(output, WebAssets.Sequence, WebAssets.LabVersion, "", false);
    }
}

public static class UpdateVerifier
{
    public const int MaxFileBytes = 5_000_000;
    public const string AppId = "local.dicelab.lab";

    /// Object members by name; refuses duplicate names so there is only one way to read the file.
    static Dictionary<string, JsonElement> Members(JsonElement obj)
    {
        if (obj.ValueKind != JsonValueKind.Object) throw new UpdateRefused("not an object");
        var d = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var prop in obj.EnumerateObject())
            if (!d.TryAdd(prop.Name, prop.Value)) throw new UpdateRefused("duplicate member");
        return d;
    }

    static string? Str(Dictionary<string, JsonElement> m, string key) =>
        m.TryGetValue(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// A JSON whole number only (not true/false, not 1.5).
    static long? ExactInt(Dictionary<string, JsonElement> m, string key) =>
        m.TryGetValue(key, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out var n) ? n : null;

    static readonly JsonDocumentOptions JsonOptions = new() { MaxDepth = 16 };

    /// Skips a UTF-8 byte order mark, which Swift's JSON reader also accepts.
    static ReadOnlyMemory<byte> NoBom(byte[] b) =>
        b.Length >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF ? b.AsMemory(3) : b.AsMemory();

    /// Checks a .dicelab file completely, against the given 32-byte Ed25519 public key.
    /// Throws UpdateRefused unless every check passes.
    public static LabContent Verify(byte[] fileData, byte[] publicKey)
    {
        if (fileData.Length > MaxFileBytes) throw new UpdateRefused("The file is too large to be a Lab update.");
        byte[] payload, signature;
        try
        {
            using var outerDoc = JsonDocument.Parse(NoBom(fileData), JsonOptions);
            var outer = Members(outerDoc.RootElement);
            if (ExactInt(outer, "format") != 1) throw new UpdateRefused("format");
            payload = LabFiles.StrictBase64(Str(outer, "payload")) ?? throw new UpdateRefused("payload");
            signature = LabFiles.StrictBase64(Str(outer, "signature")) ?? throw new UpdateRefused("signature");
            if (signature.Length != 64) throw new UpdateRefused("signature length");
        }
        catch (Exception e) when (e is JsonException or UpdateRefused or ArgumentException)
        {
            throw new UpdateRefused("The file is not a Lab update.");
        }
        if (publicKey.Length != 32) throw new UpdateRefused("The app's update key is unreadable.");
        // Nothing inside the payload is trusted until this passes.
        if (!Ed25519.Verify(publicKey, payload, signature))
            throw new UpdateRefused("The signature does not match. The file was changed or was not made for this app.");

        Dictionary<string, JsonElement> p;
        JsonDocument payloadDoc;
        try
        {
            payloadDoc = JsonDocument.Parse(NoBom(payload), JsonOptions);
            p = Members(payloadDoc.RootElement);
        }
        catch (Exception e) when (e is JsonException or UpdateRefused or ArgumentException)
        {
            throw new UpdateRefused("The update's contents are not in the expected form.");
        }
        using (payloadDoc)
        {
            var seq = ExactInt(p, "sequence");
            var version = Str(p, "labVersion");
            if (ExactInt(p, "format") != 1 || Str(p, "app") != AppId || seq is not (> 0 and < 1_000_000_000)
                || version == null || !Regex.IsMatch(version, @"^[A-Za-z0-9_.-]{1,64}\z")
                || !p.TryGetValue("files", out var filesElement) || filesElement.ValueKind != JsonValueKind.Object)
                throw new UpdateRefused("The update's contents are not in the expected form.");

            Dictionary<string, JsonElement> files;
            try { files = Members(filesElement); }
            catch (UpdateRefused) { throw new UpdateRefused("The update holds unexpected files."); }
            // Exactly the Lab's own files; content types come from the app, never the file.
            if (!files.Keys.ToHashSet(StringComparer.Ordinal).SetEquals(WebAssets.Files.Keys))
                throw new UpdateRefused("The update holds unexpected files.");

            var output = new Dictionary<string, LoadedFile>(StringComparer.Ordinal);
            foreach (var (path, value) in files)
            {
                Dictionary<string, JsonElement> entry;
                try { entry = Members(value); }
                catch (UpdateRefused) { throw new UpdateRefused("A file inside the update failed its integrity check."); }
                var hash = Str(entry, "sha256");
                var data = LabFiles.StrictBase64(Str(entry, "base64"));
                if (hash == null || !Regex.IsMatch(hash, @"^[0-9a-f]{64}\z") || data == null
                    || LabFiles.Sha256Hex(data) != hash)
                    throw new UpdateRefused("A file inside the update failed its integrity check.");
                output[path] = new LoadedFile(WebAssets.Files[path].MimeType, data);
            }
            var created = "";
            var c = Str(p, "created");
            if (c != null && c.Length >= 10 && Regex.IsMatch(c.Substring(0, 10), @"^[0-9]{4}-[0-9]{2}-[0-9]{2}\z"))
                created = c.Substring(0, 10);
            return new LabContent(output, (int)seq!.Value, version, created, true);
        }
    }
}

/// Which Lab is in use. Used only on the UI thread.
public sealed class ContentStore
{
    readonly string _dir;
    readonly byte[] _publicKey;
    public LabContent? Active { get; private set; } = LabFiles.BuiltIn;
    public string? LaunchNotice { get; private set; }

    string SavedUpdatePath => Path.Combine(_dir, "installed-update.dicelab");
    string HighestPath => Path.Combine(_dir, "highest-installed-update.txt");

    /// Highest update number ever installed. Updates below it are refused, even after going back
    /// to the built-in Lab.
    public int HighestInstalled
    {
        get
        {
            try { return int.TryParse(File.ReadAllText(HighestPath).Trim(), out var n) && n > 0 ? n : 0; }
            catch (Exception) { return 0; }
        }
    }

    /// The lowest update number that may be installed now.
    public int MinimumAllowed => Math.Max((Active?.Sequence ?? int.MaxValue - 1) + 1, HighestInstalled);

    public ContentStore(string dataDirectory, byte[] publicKey)
    {
        _dir = dataDirectory;
        _publicKey = publicKey;
        var builtIn = LabFiles.BuiltIn;
        if (builtIn == null || !File.Exists(SavedUpdatePath)) return;
        try
        {
            if (new FileInfo(SavedUpdatePath).Length > UpdateVerifier.MaxFileBytes) throw new UpdateRefused("too large");
            var update = UpdateVerifier.Verify(File.ReadAllBytes(SavedUpdatePath), _publicKey);
            if (update.Sequence > builtIn.Sequence && update.Sequence >= HighestInstalled)
                Active = update;
            else
                TryDelete(SavedUpdatePath);   // the built-in Lab is newer, or this is an older update
        }
        catch (Exception)
        {
            TryDelete(SavedUpdatePath);
            LaunchNotice = "The installed Lab update failed its check at launch, so it was removed and the built-in Lab is in use.";
        }
    }

    static void TryDelete(string path) { try { File.Delete(path); } catch (Exception) { } }

    static void WriteAtomic(string path, byte[] data)
    {
        var temp = path + ".partial";
        File.WriteAllBytes(temp, data);
        File.Move(temp, path, overwrite: true);
    }

    /// Saves the exact verified bytes, then switches to them. Throws if saving fails (nothing changes).
    public void Install(LabContent content, byte[] fileData)
    {
        Directory.CreateDirectory(_dir);
        WriteAtomic(SavedUpdatePath, fileData);
        Active = content;
        if (content.Sequence > HighestInstalled)
        {
            try { WriteAtomic(HighestPath, System.Text.Encoding.ASCII.GetBytes(content.Sequence.ToString())); }
            catch (Exception) { }   // the update itself is saved; only the no-going-back floor is missed
        }
    }

    public void RevertToBuiltIn()
    {
        if (File.Exists(SavedUpdatePath)) File.Delete(SavedUpdatePath);
        Active = LabFiles.BuiltIn;
    }
}
