# Secret Encryption

This service encrypts sensitive integration secrets (Google tokens, etc.) using AES-256-GCM before storing them in the database.

- Algorithm: AES-256-GCM
- IV length: 12 bytes
- Tag: 16 bytes (auth tag)
- Format: Base64-encoded string in the form `iv:tag:ciphertext`

## Environment

Set an encryption key that is 32 bytes long. You can provide it as hex or base64.

- ENCRYPTION_KEY=base64-encoded-32-bytes
  - Example: `ENCRYPTION_KEY=3u4QO1Xr8d2r6Jb6lXyq8BCu4e1m8s3zCw8W3kJ1mZ8=`
- Or hex: 64 hex chars
  - Example: `ENCRYPTION_KEY=8f2a7c5c6b1d3e4f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5`

For development convenience, if ENCRYPTION_KEY is not a valid base64/hex string, its UTF-8 bytes will be used (not recommended for production).

## Rotation

For production, store keys in a KMS (AWS KMS, GCP KMS, HashiCorp Vault). To rotate keys safely:

1. Introduce a new key alongside the old one; keep both available.
2. Re-encrypt secrets in batches with the new key.
3. Switch decryption to prefer the new key.
4. Remove the old key once all data is migrated.

## Scope

- Currently encrypted: Google Calendar accessToken and refreshToken.
- Planned: Client secrets and other provider tokens once Prisma migration is applied.
