#ifndef AppVersion
  #define AppVersion "0.5.0"
#endif
#ifndef SourceExe
  #define SourceExe "..\target\release\roblox-automator.exe"
#endif

[Setup]
AppId={{8F9CD519-FB43-4BB8-88A4-600C11EA779B}
AppName=Roblox Automator
AppVersion={#AppVersion}
AppPublisher=Pawel Antczak
AppPublisherURL=https://github.com/pawelantczak/roblox-automator
AppSupportURL=https://github.com/pawelantczak/roblox-automator/issues
DefaultDirName={autopf}\Roblox Automator
DefaultGroupName=Roblox Automator
DisableProgramGroupPage=yes
PrivilegesRequired=admin
OutputDir=..\release-dist
OutputBaseFilename=Roblox-Automator-Setup-v{#AppVersion}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\roblox-automator.exe
AppMutex=Global\RobloxAutomator_Mutex
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#SourceExe}"; DestDir: "{app}"; DestName: "roblox-automator.exe"; Flags: ignoreversion

[Icons]
Name: "{group}\Roblox Automator"; Filename: "{app}\roblox-automator.exe"
Name: "{group}\Uninstall Roblox Automator"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Roblox Automator"; Filename: "{app}\roblox-automator.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\roblox-automator.exe"; Description: "{cm:LaunchProgram,Roblox Automator}"; Flags: nowait postinstall skipifsilent
