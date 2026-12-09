# Word Game Solver

Webapp per Scrabble e NYT Crossplay che trova le mosse con il punteggio più alto. Funziona tutta nel browser, senza IA e senza server.

- `index.html`: l'interfaccia
- `engine.js`: il motore che cerca le mosse e calcola i punteggi
- `ocr.js`: la lettura degli screenshot di Crossplay, con il confronto a modelli
- `dict.js`: il dizionario compresso, unione di ENABLE (pubblico dominio) e della [wordlist Wordnik](https://github.com/wordnik/wordlist) (MIT)

## Pubblicarla con GitHub Pages

1. Carica questi file nella radice di un repository.
2. Vai in Settings → Pages → Source: "Deploy from a branch", branch `main`, cartella `/ (root)`.
3. Dopo un minuto il sito è online su `https://<utente>.github.io/<repo>/`.
