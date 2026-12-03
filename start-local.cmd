@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo Open http://127.0.0.1:8765/ in your browser.
echo Keep this window open while using the map. Press Ctrl+C to stop.
where python.exe >nul 2>nul
if errorlevel 1 (
    py -3 -m http.server 8765 --bind 127.0.0.1 --directory dist
) else (
    python.exe -m http.server 8765 --bind 127.0.0.1 --directory dist
)
set "server_exit=%errorlevel%"
if not "%server_exit%"=="0" pause
popd
exit /b %server_exit%
