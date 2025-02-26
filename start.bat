set LOCAL_HOME=%CD%
set LOCAL_HOME=%LOCAL_HOME:\=/%
set NPM_HOME=%APPDATA%\npm
set PATH=%LOCAL_HOME%/scripts;%NPM_HOME%;%PATH%
cd simulator
start cmd /k
start cmd /k code .
rem start cmd /k idea64 .
start cmd /k npm install && npm start
echo "to create release: npm run build"