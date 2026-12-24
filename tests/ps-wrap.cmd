@echo off
echo %date% %time% ARGS: %* >> "%RUNNER_TEMP%\ps-wrap.log"
powershell.exe %* >> "%RUNNER_TEMP%\ps-wrap.log" 2>&1
echo %date% %time% EXIT %ERRORLEVEL% >> "%RUNNER_TEMP%\ps-wrap.log"
