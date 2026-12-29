@echo off
rem Meowdoku H5 (meowphone) launcher
rem Server root = meowdoku folder so /web/data/apk levels are reachable.
cd /d "%~dp0.."
echo Starting Meowdoku H5 at http://127.0.0.1:8800/meowphone/index.html
start "" "http://127.0.0.1:8800/meowphone/index.html"
python -m http.server 8800
