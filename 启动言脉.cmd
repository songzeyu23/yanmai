@echo off
cd /d "%~dp0"
echo Open http://127.0.0.1:5198/ in a browser. Press Ctrl+C to stop.
node server.mjs
pause
