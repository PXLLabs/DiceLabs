// Ed25519 signature VERIFICATION only (RFC 8032, section 5.1.7), written out in full so the
// app needs no third-party crypto library. .NET 8 has no built-in Ed25519.
// It runs only on public data (the update file and the public key built into the app), so it
// does not need to be constant time. It matches OpenSSL / CryptoKit behaviour: S must be below
// the group order L, the public key must decode to a curve point, and the recomputed R must
// encode to exactly the 32 bytes in the signature.
using System;
using System.Numerics;
using System.Security.Cryptography;

namespace DiceLab;

public static class Ed25519
{
    static readonly BigInteger P = BigInteger.Pow(2, 255) - 19;
    static readonly BigInteger L = BigInteger.Pow(2, 252) + BigInteger.Parse("27742317777372353535851937790883648493");
    static readonly BigInteger D = Mod(-121665 * Inv(121666));
    static readonly BigInteger D2 = Mod(2 * D);
    static readonly BigInteger SqrtM1 = BigInteger.ModPow(2, (P - 1) / 4, P);
    static readonly Point B = BasePoint();

    readonly struct Point
    {
        public readonly BigInteger X, Y, Z, T;
        public Point(BigInteger x, BigInteger y, BigInteger z, BigInteger t) { X = x; Y = y; Z = z; T = t; }
    }

    static BigInteger Mod(BigInteger a) { var r = a % P; return r.Sign < 0 ? r + P : r; }
    static BigInteger Inv(BigInteger a) => BigInteger.ModPow(Mod(a), P - 2, P);

    static Point Identity => new Point(0, 1, 1, 0);

    static Point Add(Point p, Point q)
    {
        var a = Mod((p.Y - p.X) * (q.Y - q.X));
        var b = Mod((p.Y + p.X) * (q.Y + q.X));
        var c = Mod(p.T * D2 * q.T);
        var d = Mod(p.Z * 2 * q.Z);
        var e = b - a; var f = d - c; var g = d + c; var h = b + a;
        return new Point(Mod(e * f), Mod(g * h), Mod(f * g), Mod(e * h));
    }

    static Point Double(Point p)
    {
        var a = Mod(p.X * p.X);
        var b = Mod(p.Y * p.Y);
        var c = Mod(2 * p.Z * p.Z);
        var h = a + b;
        var e = Mod(h - Mod((p.X + p.Y) * (p.X + p.Y)));
        var g = a - b;
        var f = c + g;
        return new Point(Mod(e * f), Mod(g * h), Mod(f * g), Mod(e * h));
    }

    static Point Negate(Point p) => new Point(Mod(-p.X), p.Y, p.Z, Mod(-p.T));

    static Point Multiply(BigInteger k, Point p)
    {
        var result = Identity;
        var addend = p;
        while (k.Sign > 0)
        {
            if (!k.IsEven) result = Add(result, addend);
            addend = Double(addend);
            k >>= 1;
        }
        return result;
    }

    static BigInteger FromLE(ReadOnlySpan<byte> bytes) => new BigInteger(bytes, isUnsigned: true, isBigEndian: false);

    static byte[] Encode(Point p)
    {
        var zi = Inv(p.Z);
        var x = Mod(p.X * zi);
        var y = Mod(p.Y * zi);
        var outBytes = new byte[32];
        var yb = y.ToByteArray(isUnsigned: true, isBigEndian: false);
        Array.Copy(yb, outBytes, Math.Min(yb.Length, 32));
        if (!x.IsEven) outBytes[31] |= 0x80;
        return outBytes;
    }

    /// RFC 8032 5.1.3 point decoding. Returns false for anything that is not a valid encoding.
    static bool TryDecode(ReadOnlySpan<byte> s, out Point point)
    {
        point = Identity;
        if (s.Length != 32) return false;
        var copy = s.ToArray();
        int xSign = copy[31] >> 7;
        copy[31] &= 0x7F;
        var y = FromLE(copy);
        if (y >= P) return false;
        var y2 = Mod(y * y);
        var u = Mod(y2 - 1);
        var v = Mod(D * y2 + 1);
        var v3 = Mod(v * v * v);
        var v7 = Mod(v3 * v3 * v);
        var x = Mod(u * v3 * BigInteger.ModPow(Mod(u * v7), (P - 5) / 8, P));
        var vx2 = Mod(v * x * x);
        if (vx2 == u) { }
        else if (vx2 == Mod(-u)) x = Mod(x * SqrtM1);
        else return false;
        if (x.IsZero && xSign == 1) return false;
        if ((int)(x & 1) != xSign) x = Mod(-x);
        point = new Point(x, y, 1, Mod(x * y));
        return true;
    }

    static Point BasePoint()
    {
        var y = Mod(4 * Inv(5));
        var enc = new byte[32];
        var yb = y.ToByteArray(isUnsigned: true, isBigEndian: false);
        Array.Copy(yb, enc, Math.Min(yb.Length, 32));   // sign bit 0: the base point's x is even
        if (!TryDecode(enc, out var b)) throw new InvalidOperationException("Ed25519 base point failed to decode");
        return b;
    }

    /// True only if signature is a valid Ed25519 signature of message under the 32-byte publicKey.
    public static bool Verify(ReadOnlySpan<byte> publicKey, ReadOnlySpan<byte> message, ReadOnlySpan<byte> signature)
    {
        if (publicKey.Length != 32 || signature.Length != 64) return false;
        var rBytes = signature.Slice(0, 32);
        var s = FromLE(signature.Slice(32, 32));
        if (s >= L) return false;
        if (!TryDecode(publicKey, out var a)) return false;

        byte[] hash;
        using (var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA512))
        {
            sha.AppendData(rBytes);
            sha.AppendData(publicKey);
            sha.AppendData(message);
            hash = sha.GetHashAndReset();
        }
        var k = FromLE(hash) % L;
        // R' = [S]B - [k]A must encode to exactly the R bytes in the signature.
        var rCheck = Add(Multiply(s, B), Multiply(k, Negate(a)));
        var enc = Encode(rCheck);
        return CryptographicOperations.FixedTimeEquals(enc, rBytes);
    }
}
