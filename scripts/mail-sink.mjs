/**
 * Boîte de réception de test : un serveur SMTP local qui accepte tout et écrit
 * chaque courriel reçu dans un fichier (une ligne JSON par courriel).
 *
 *   MAIL_SINK_MODULES=/chemin/avec/node_modules MAIL_SINK_FILE=/tmp/mails.jsonl \
 *     node scripts/mail-sink.mjs
 *
 * Les paquets `smtp-server` et `mailparser` sont installés à part (pas dans
 * package.json) : `npm i --prefix <dossier> smtp-server mailparser`.
 * Pour s'en servir, lancer l'application avec EMAIL_SERVER_HOST=127.0.0.1,
 * EMAIL_SERVER_PORT=2525, EMAIL_SERVER_USER=test, EMAIL_SERVER_PASSWORD=test et
 * EMAIL_FROM=noreply@e2e.example. Aucun courriel ne quitte la machine.
 */
import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";

const modules = process.env.MAIL_SINK_MODULES;
if (!modules) throw new Error("MAIL_SINK_MODULES is required");
const require = createRequire(`${modules}/noop.js`);
const { SMTPServer } = require("smtp-server");
const { simpleParser } = require("mailparser");

const file = process.env.MAIL_SINK_FILE || "mail-sink.jsonl";
const port = Number(process.env.MAIL_SINK_PORT || 2525);

const server = new SMTPServer({
  authOptional: true,
  allowInsecureAuth: true,
  disabledCommands: ["STARTTLS"],
  onAuth: (auth, _session, done) => done(null, { user: auth.username }),
  onData(stream, _session, done) {
    simpleParser(stream)
      .then((mail) => {
        appendFileSync(
          file,
          JSON.stringify({
            at: new Date().toISOString(),
            to: (mail.to?.value ?? []).map((a) => a.address?.toLowerCase()),
            subject: mail.subject ?? "",
            text: (mail.text ?? "").slice(0, 4000),
          }) + "\n",
        );
        done();
      })
      .catch(done);
  },
});

server.listen(port, "127.0.0.1", () => console.log(`mail sink listening on ${port}, writing to ${file}`));
