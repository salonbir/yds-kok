using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace YdsApp.Infrastructure;

/// <summary>Random secrets for sessions and reviewers.</summary>
public static class AccessKey
{
    public static string Create() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    // A plain hash is enough: the key is 256 random bits, so unlike a password it cannot be guessed.
    public static byte[] Hash(string key) => SHA256.HashData(Encoding.UTF8.GetBytes(key));
}
