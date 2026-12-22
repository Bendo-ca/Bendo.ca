// Doit être importé AVANT tout module qui lit la politique légale : ES modules évalue les
// imports dans l'ordre, donc cette variable est posée avant le reste.
process.env.NEXT_PUBLIC_LEGAL_JURISDICTION = "none";
export {};
