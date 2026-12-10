@echo off
echo Starting Ganache (same accounts every time, data saved in C:\ganache-data)
echo Stop it with Ctrl+C (answer Y if asked) - do not just close the window.
echo.
ganache --wallet.mnemonic "test test test test test test test test test test test junk" --database.dbPath "C:\ganache-data"
pause