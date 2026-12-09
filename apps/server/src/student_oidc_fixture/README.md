# Loopback OIDC pilot

This is a synthetic protocol rehearsal, not production sign-in. It uses
an HTTPS loopback discovery/JWKS server, freshly generated signed tokens,
two fictional members, and the existing disposable Mongo fixture. It does
not open a public endpoint, connect to an outside issuer or read a real
record. The fixture issuer is not a general OIDC implementation or Keycloak.

The [fixture client](loopback-login.ts) binds a callback to one attempt with
state, nonce and S256 PKCE. The provider checks the verifier against the
recorded challenge and consumes the code on exchange. The client requires an
exact issuer and audience, expected token type, a unique trusted signing
key, trip- and token-expiry checks, and matching subject and session claims.
Only the server-owned membership supplies the account ID and role.

The [tests](__tests__/oidc.integration.ts) cover callback replay, foreign
state, nonce mismatch, wrong verifier, bad signature, off-loopback discovery,
expiry, revocation and cross-owner isolation after reconnect. CI trusts a
fresh test certificate only for this command and reuses the disposable
loopback MongoDB replica set; no SSL checks are disabled.

A real provider adapter must come from the selected provider's supported
OIDC implementation. This fixture does not certify a hosted issuer, a real
school account, public deployment, real-data export or cutover.
