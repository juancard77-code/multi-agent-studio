@echo off
setlocal
set "ROOT=%~dp0"
set "GIT_SH=C:\Program Files\Git\bin\sh.exe"
if not exist "%GIT_SH%" set "GIT_SH=sh"
echo Syncing %ROOT% ...
"%GIT_SH%" "%ROOT%tools\session-start.sh" --strict "%ROOT%"
echo.
pause
