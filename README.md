# CSRF Demo

Simple CSRF vulnerable and patched bank demo using Node.js, Express, SQLite and HTTPS.

## Requirements

- Node.js
- npm
- mkcert

Install dependencies:

```bash
npm install
```

## 1. `/etc/hosts`

Add these lines to `/etc/hosts`:

```text
127.0.0.1 bank.test
127.0.0.1 attack.test
```

On macOS:

```bash
sudo nano /etc/hosts
```

## 2. SSL Certificates

This project uses HTTPS for the bank and attack server.

Install mkcert:

```bash
brew install mkcert
mkcert -install
```

Create the certificates:

```bash
mkdir certificates
cd certificates
mkcert bank.test attack.test
cd ..
```

The `certificates` folder should contain:

```text
bank.test+1.pem
bank.test+1-key.pem
```

## 3. Run

Start the vulnerable bank:

```bash
node server_unpatch.js
```

Start the patched bank:

```bash
node server_patch.js
```

Start the attack server:

```bash
node attack/server.js
```

Bank:

```text
https://bank.test:3000
```

Attack page:

```text
https://attack.test:4000
```

## Notes

- `server_unpatch.js` is the vulnerable version.
- `server_patch.js` is the protected version.
- `bank.db` is created automatically.
- `/etc/hosts` and SSL certificates must be configured locally.
- SSL certificates should not be committed to Git.
