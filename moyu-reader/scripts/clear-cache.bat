@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ============================================================
echo   摸鱼阅读 - 缓存清理工具
echo ============================================================
echo.

:: 检查应用是否正在运行
tasklist /FI "IMAGENAME eq electron.exe" /FI "STATUS eq running" >nul 2>&1
if !errorlevel! equ 0 (
    echo ❌ 检测到应用正在运行
    echo    请先关闭应用后再运行此脚本
    pause
    exit /b 1
)

:: 获取 AppData 路径
for /f "tokens=2*" %%a in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders" /v AppData 2^>nul') do (
    set "APPDATA=%%b"
)

set "MoyuReaderDir=%APPDATA%\moyu-reader"

:: 检查配置目录是否存在
if exist "%MoyuReaderDir%" (
    echo 📂 找到配置目录:
    echo    %MoyuReaderDir%
    echo.

    :: 显示目录内容
    echo 📁 配置目录内容:
    dir /b "%MoyuReaderDir%" 2>nul
    echo.

    :: 确认删除
    set /p CONFIRM="确认删除以上配置目录？(y/N): "
    if /i not "!CONFIRM!"=="y" (
        echo 取消操作
        pause
        exit /b 0
    )

    :: 备份配置（可选）
    set "BackupDir=%APPDATA%\moyu-reader-backup-%date:~0,4%%date:~5,2%%date:~8,2%-%time:~0,2%%time:~3,2%%time:~6,2%"
    echo.
    echo 📦 备份配置到:
    echo    %BackupDir%
    xcopy "%MoyuReaderDir%" "%BackupDir%" /E /I /Y >nul 2>&1

    :: 删除配置目录
    echo.
    echo 🗑️  正在删除配置目录...
    rmdir /s /q "%MoyuReaderDir%" 2>nul

    if exist "%MoyuReaderDir%" (
        echo ❌ 删除失败
        echo    请手动删除: %MoyuReaderDir%
        pause
        exit /b 1
    ) else (
        echo ✅ 删除成功
    )
) else (
    echo ℹ️  配置目录不存在
    echo    %MoyuReaderDir%
    echo.
    echo 可能原因:
    echo    1. 应用从未运行过
    echo    2. 配置已存储在其他位置
    echo.
)

echo.
echo ============================================================
echo   下一步操作
echo ============================================================
echo.
echo 1. 启动应用:
echo    npm run dev
echo.
echo 2. 打开书源管理，点击"检测"按钮
echo.
echo 3. 查看检测结果
echo.
echo ============================================================
pause
