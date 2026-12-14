# Guion para tu vídeo de INIZIO (2-3 minutos, en inglés)

Graba tu pantalla con tu voz. No hace falta que sea perfecto; que se entienda que el código es tuyo.

1. **Intro (15 s):** "Hi, I'm Jaime Castillo, from Brno. This is my practical task: a page that
   extracts organic Google results for any keyword."
2. **Demo (45 s):** Abre la app, escribe una palabra clave (p. ej. "práce Brno"), elige
   Čeština, pulsa Search. Muestra la tabla y ordena por título y por posición.
   Cambia a English o Deutsch y repite con otra palabra.
3. **JSON (20 s):** Pulsa "Download JSON" y abre el archivo: "Results are saved in
   machine-readable JSON with position, title, URL and description."
4. **Código (45 s):** Abre `src/parser.js`: "The parser is pure functions with no
   dependencies: buildSearchUrl picks the Google domain per language,
   parseOrganicResults extracts the organic results and removes duplicates and
   Google's own links." Abre `src/server.js` un momento: "A small Node server
   serves the page and the API, and saves each search as JSON."
5. **Tests (20 s):** En terminal: `npm test`. Muestra los 6 tests en verde.
6. **Cierre (15 s):** "It also runs with one command: docker compose up.
   Thank you, I hope we meet soon." Si quieres, añade con naturalidad:
   "I speak Spanish and English; my Czech is still basic, but I'm learning."
