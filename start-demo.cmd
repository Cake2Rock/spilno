@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.bin\wrangler.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
echo Open http://127.0.0.1:8897/ when the server is ready.
call npm.cmd run demo
if errorlevel 1 goto failed
exit /b 0
:failed
echo Check Node.js and the error message above.
pause
exit /b 1
