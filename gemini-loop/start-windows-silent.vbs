Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
extraArgs = ""
If WScript.Arguments.Count = 2 Then
  If LCase(WScript.Arguments(0)) <> "-openantigravity" Then WScript.Quit 1
  If LCase(fso.GetFileName(WScript.Arguments(1))) <> "antigravity.exe" Then WScript.Quit 1
  extraArgs = " -OpenAntigravity """ & WScript.Arguments(1) & """"
ElseIf WScript.Arguments.Count = 1 Then
  extraArgs = " " & WScript.Arguments(0)
End If
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & scriptDir & "\start-windows.ps1""" & extraArgs
shell.Run cmd, 0, False
