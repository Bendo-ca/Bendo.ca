"use client";

import { useEffect } from "react";
import {
  AlertTriangle,
  RefreshCw,
  Home,
} from "lucide-react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

// Cette page remplace le layout racine : aucun fournisseur de langue n'existe ici.
// Elle lit donc elle-même le cookie de langue (français par défaut) avec un petit dictionnaire intégré.
const TEXT = {
  fr: {
    title: "Erreur critique - Bendo",
    heading: "Erreur critique de l'application",
    lead: "Une erreur critique a empêché l'application de se charger",
    what: "Que s'est-il passé?",
    body: "Une erreur critique s'est produite dans le cœur de l'application. Elle est généralement causée par un problème de configuration, un problème réseau ou une panne temporaire du serveur.",
    dev: "Détails techniques (mode développement)",
    message: "Message d'erreur :",
    digest: "Identifiant de l'erreur :",
    stack: "Trace :",
    reference: "Référence de l'erreur :",
    referenceHelp: "Veuillez inclure cette référence si vous communiquez avec le soutien.",
    retry: "Réessayer",
    home: "Aller à l'accueil",
    help: "Besoin d'aide immédiate?",
    support: "Communiquer avec le soutien",
    status: "État du système",
  },
  en: {
    title: "Critical Error - Bendo",
    heading: "Critical Application Error",
    lead: "We encountered a critical error that prevented the application from loading",
    what: "What happened?",
    body: "A critical error occurred in the application's core system. This is usually caused by a configuration issue, network problem, or temporary server error.",
    dev: "Technical Details (Development Mode)",
    message: "Error Message:",
    digest: "Error Digest:",
    stack: "Stack Trace:",
    reference: "Error Reference:",
    referenceHelp: "Please include this reference when contacting support.",
    retry: "Try Again",
    home: "Go to Homepage",
    help: "Need immediate assistance?",
    support: "Contact Support",
    status: "System Status",
  },
} as const;

function readLanguage(): "fr" | "en" {
  if (typeof document === "undefined") return "fr";
  const match = document.cookie.match(/(?:^|;\s*)bendo-lang=(fr|en)/);
  return match ? (match[1] as "fr" | "en") : "fr";
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const language = readLanguage();
  const text = TEXT[language];
  useEffect(() => {
    // Log critical error
    console.error("Critical Application Error:", {
      message: error.message,
      stack: error.stack,
      digest: error.digest,
      timestamp: new Date().toISOString(),
    });

    // In production, send to error monitoring service
    if (process.env.NODE_ENV === "production") {
      // TODO: Send to error monitoring service (e.g., Sentry, LogRocket)
      try {
        // Example: Sentry.captureException(error);
      } catch (e) {
        console.error("Failed to log error to monitoring service:", e);
      }
    }
  }, [error]);

  return (
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{text.title}</title>
        <style>{`
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1rem;
            color: #1f2937;
          }
          
          .container {
            background: white;
            border-radius: 1rem;
            box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
            max-width: 42rem;
            width: 100%;
            overflow: hidden;
          }
          
          .header {
            background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
            padding: 2rem;
            text-align: center;
            color: white;
          }
          
          .icon-container {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 5rem;
            height: 5rem;
            background: rgba(255, 255, 255, 0.2);
            border-radius: 50%;
            margin-bottom: 1rem;
          }
          
          .icon {
            width: 3rem;
            height: 3rem;
          }
          
          .header h1 {
            font-size: 2rem;
            font-weight: 700;
            margin-bottom: 0.5rem;
          }
          
          .header p {
            font-size: 1rem;
            opacity: 0.95;
          }
          
          .content {
            padding: 2rem;
          }
          
          .alert {
            background: #fef2f2;
            border: 1px solid #fecaca;
            border-radius: 0.5rem;
            padding: 1rem;
            margin-bottom: 1.5rem;
          }
          
          .alert-title {
            font-weight: 600;
            color: #991b1b;
            margin-bottom: 0.5rem;
          }
          
          .alert-description {
            color: #7f1d1d;
            font-size: 0.875rem;
            line-height: 1.5;
          }
          
          .error-details {
            background: #f9fafb;
            border: 1px solid #e5e7eb;
            border-radius: 0.5rem;
            padding: 1rem;
            margin-bottom: 1.5rem;
          }
          
          .error-details summary {
            cursor: pointer;
            font-weight: 500;
            color: #4b5563;
            user-select: none;
          }
          
          .error-details summary:hover {
            color: #1f2937;
          }
          
          .error-code {
            background: #1f2937;
            color: #f3f4f6;
            padding: 1rem;
            border-radius: 0.375rem;
            font-family: 'Courier New', monospace;
            font-size: 0.75rem;
            overflow-x: auto;
            margin-top: 0.75rem;
            white-space: pre-wrap;
            word-break: break-all;
          }
          
          .actions {
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
            margin-bottom: 1.5rem;
          }
          
          @media (min-width: 640px) {
            .actions {
              flex-direction: row;
            }
          }
          
          .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.5rem;
            padding: 0.75rem 1.5rem;
            border-radius: 0.5rem;
            font-weight: 500;
            font-size: 0.875rem;
            cursor: pointer;
            transition: all 0.2s;
            text-decoration: none;
            border: none;
            flex: 1;
          }
          
          .btn-primary {
            background: #667eea;
            color: white;
          }
          
          .btn-primary:hover {
            background: #5568d3;
          }
          
          .btn-secondary {
            background: #f3f4f6;
            color: #1f2937;
            border: 1px solid #d1d5db;
          }
          
          .btn-secondary:hover {
            background: #e5e7eb;
          }
          
          .footer {
            border-top: 1px solid #e5e7eb;
            padding: 1.5rem 2rem;
            text-align: center;
          }
          
          .footer-title {
            font-size: 0.875rem;
            color: #6b7280;
            margin-bottom: 0.75rem;
          }
          
          .footer-links {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
            justify-content: center;
          }
          
          .footer-link {
            font-size: 0.75rem;
            color: #667eea;
            text-decoration: none;
            padding: 0.25rem 0.75rem;
          }
          
          .footer-link:hover {
            text-decoration: underline;
          }
          
          .error-ref {
            text-align: center;
            margin-top: 1rem;
            font-size: 0.75rem;
            color: #6b7280;
          }
          
          .error-ref code {
            background: #f3f4f6;
            padding: 0.125rem 0.375rem;
            border-radius: 0.25rem;
            font-family: 'Courier New', monospace;
          }
        `}</style>
      </head>
      <body>
        <div className="container">
          <div className="header">
            <div className="icon-container">
              <AlertTriangle className="icon" />
            </div>
            <h1>{text.heading}</h1>
            <p>{text.lead}</p>
          </div>

          <div className="content">
            <div className="alert">
              <div className="alert-title">{text.what}</div>
              <div className="alert-description">
                {text.body}
              </div>
            </div>

            {process.env.NODE_ENV === "development" && (
              <div className="error-details">
                <details>
                  <summary>{text.dev}</summary>
                  <div className="error-code">
                    <div><strong>{text.message}</strong></div>
                    <div>{error.message}</div>
                    {error.digest && (
                      <>
                        <div style={{ marginTop: '0.5rem' }}><strong>{text.digest}</strong></div>
                        <div>{error.digest}</div>
                      </>
                    )}
                    {error.stack && (
                      <>
                        <div style={{ marginTop: '0.5rem' }}><strong>{text.stack}</strong></div>
                        <div>{error.stack}</div>
                      </>
                    )}
                  </div>
                </details>
              </div>
            )}

            {process.env.NODE_ENV === "production" && error.digest && (
              <div className="error-ref">
                <p>{text.reference} <code>{error.digest}</code></p>
                <p style={{ marginTop: '0.25rem' }}>
                  {text.referenceHelp}
                </p>
              </div>
            )}

            <div className="actions">
              <button onClick={() => reset()} className="btn btn-primary">
                <RefreshCw style={{ width: '1rem', height: '1rem' }} />
                {text.retry}
              </button>
              <a href="/" className="btn btn-secondary">
                <Home style={{ width: '1rem', height: '1rem' }} />
                {text.home}
              </a>
            </div>

            <div className="footer">
              <div className="footer-title">{text.help}</div>
              <div className="footer-links">
                <a href="mailto:support@bendo.ca" className="footer-link">
                  {text.support}
                </a>
                <a href="https://status.bendo.ca" className="footer-link" target="_blank" rel="noopener noreferrer">
                  {text.status}
                </a>
              </div>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}

