@echo off
title 7CodeArena Full-Stack Platform
cls
echo ============================================================
echo   Starting 7CodeArena Full-Stack Platform
echo ============================================================
echo.
echo Launching services:
echo   - Central Command Hub:  http://localhost:5000
echo   - Job Seeker Panel:     http://localhost:5173
echo   - Recruiter Panel:      http://localhost:5174
echo   - Backend REST API:     http://localhost:5000/api
echo.
cd /d "%~dp07codearena-frontend"
node unified-server.js
pause

