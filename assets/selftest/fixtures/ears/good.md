# Requirements (EARS conforming)

- THE SYSTEM SHALL authenticate users via OAuth2.
- WHEN a user submits valid credentials THE SYSTEM SHALL issue a session token.
- WHILE a session is active THE SYSTEM SHALL refresh the token every 30 minutes.
- IF authentication fails 5 times THEN THE SYSTEM SHALL lock the account for 15 minutes.
- WHERE biometric login is enabled THE SYSTEM SHALL support fingerprint authentication.