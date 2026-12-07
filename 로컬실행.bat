@echo off
cd /d "%~dp0"
echo http://localhost:8765 를 브라우저로 여세요. 끝내려면 이 창을 닫으세요.
python -m http.server 8765 || py -m http.server 8765 || (echo Python이 없습니다. https://www.python.org 에서 설치하세요. & pause)
