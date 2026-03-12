@echo off
echo ===========================================
echo    OUTREACH AI - INICIALIZADOR LOCAL
echo ===========================================
echo.
echo [1/2] Iniciando Servidor Backend (API)...
start "Backend API (Porta 8080)" cmd /k "node server.js"
echo Servidor Backend em processo de inicializacao...
echo.
timeout /t 3 /nobreak > nul
echo [2/2] Iniciando Interface (Vite)...
cd lovable-ui
start "Interface UI (Frontend)" cmd /k "npm run dev"
echo.
echo ===========================================
echo ACESSO:
echo - Backend: http://localhost:8080
echo - Interface: Confira o link (geralmente localhost:5173) 
echo   na janela "Interface UI".
echo ===========================================
echo.
echo DICA: O arquivo session_logs.txt esta com 4GB. 
echo Recomendo deletar ele para liberar espaco.
echo.
echo Pressione qualquer tecla para fechar este aviso...
pause > nul
