$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"           
 $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
 $env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
                              
 cd C:\RiscoMyScreen     

cd C:\RiscoMyScreen                                                                                
 . .\scripts\android-env.ps1
 cd apps\mobile\android
 .\gradlew.bat assembleRelease


```
adb kill-server                                                                                    
adb start-server   
adb devices 
```



adb devices 
adb install -r "C:\RiscoMyScreen\apps\mobile\android\app\build\outputs\apk\release\app-release.apk"

cd C:\RiscoMyScreen                                                                                
 npm run desktop:dev    