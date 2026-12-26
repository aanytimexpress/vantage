// The site's icons: filled icons (Phosphor, fill weight), under the names the code already used.
// Each takes the same props as before (size, className, style, aria-*); strokeWidth is ignored.
import type { ComponentType, CSSProperties, SVGProps } from 'react'
import { Loader2 } from 'lucide-react'
import { Archive as PhArchive } from '@phosphor-icons/react/dist/ssr/Archive'
import { ArrowBendUpLeft as PhArrowBendUpLeft } from '@phosphor-icons/react/dist/ssr/ArrowBendUpLeft'
import { ArrowCounterClockwise as PhArrowCounterClockwise } from '@phosphor-icons/react/dist/ssr/ArrowCounterClockwise'
import { ArrowDown as PhArrowDown } from '@phosphor-icons/react/dist/ssr/ArrowDown'
import { ArrowElbowDownLeft as PhArrowElbowDownLeft } from '@phosphor-icons/react/dist/ssr/ArrowElbowDownLeft'
import { ArrowLeft as PhArrowLeft } from '@phosphor-icons/react/dist/ssr/ArrowLeft'
import { ArrowRight as PhArrowRight } from '@phosphor-icons/react/dist/ssr/ArrowRight'
import { ArrowSquareOut as PhArrowSquareOut } from '@phosphor-icons/react/dist/ssr/ArrowSquareOut'
import { ArrowUUpLeft as PhArrowUUpLeft } from '@phosphor-icons/react/dist/ssr/ArrowUUpLeft'
import { ArrowUp as PhArrowUp } from '@phosphor-icons/react/dist/ssr/ArrowUp'
import { ArrowsClockwise as PhArrowsClockwise } from '@phosphor-icons/react/dist/ssr/ArrowsClockwise'
import { ArrowsCounterClockwise as PhArrowsCounterClockwise } from '@phosphor-icons/react/dist/ssr/ArrowsCounterClockwise'
import { ArrowsDownUp as PhArrowsDownUp } from '@phosphor-icons/react/dist/ssr/ArrowsDownUp'
import { ArrowsIn as PhArrowsIn } from '@phosphor-icons/react/dist/ssr/ArrowsIn'
import { ArrowsLeftRight as PhArrowsLeftRight } from '@phosphor-icons/react/dist/ssr/ArrowsLeftRight'
import { ArrowsOut as PhArrowsOut } from '@phosphor-icons/react/dist/ssr/ArrowsOut'
import { ArrowsOutSimple as PhArrowsOutSimple } from '@phosphor-icons/react/dist/ssr/ArrowsOutSimple'
import { Bell as PhBell } from '@phosphor-icons/react/dist/ssr/Bell'
import { BellSlash as PhBellSlash } from '@phosphor-icons/react/dist/ssr/BellSlash'
import { BookOpen as PhBookOpen } from '@phosphor-icons/react/dist/ssr/BookOpen'
import { Briefcase as PhBriefcase } from '@phosphor-icons/react/dist/ssr/Briefcase'
import { CalendarBlank as PhCalendarBlank } from '@phosphor-icons/react/dist/ssr/CalendarBlank'
import { CalendarDots as PhCalendarDots } from '@phosphor-icons/react/dist/ssr/CalendarDots'
import { CalendarX as PhCalendarX } from '@phosphor-icons/react/dist/ssr/CalendarX'
import { CaretDown as PhCaretDown } from '@phosphor-icons/react/dist/ssr/CaretDown'
import { CaretLeft as PhCaretLeft } from '@phosphor-icons/react/dist/ssr/CaretLeft'
import { CaretRight as PhCaretRight } from '@phosphor-icons/react/dist/ssr/CaretRight'
import { ChartBar as PhChartBar } from '@phosphor-icons/react/dist/ssr/ChartBar'
import { ChatCenteredText as PhChatCenteredText } from '@phosphor-icons/react/dist/ssr/ChatCenteredText'
import { ChatCircle as PhChatCircle } from '@phosphor-icons/react/dist/ssr/ChatCircle'
import { Check as PhCheck } from '@phosphor-icons/react/dist/ssr/Check'
import { CheckCircle as PhCheckCircle } from '@phosphor-icons/react/dist/ssr/CheckCircle'
import { Checks as PhChecks } from '@phosphor-icons/react/dist/ssr/Checks'
import { CircleHalf as PhCircleHalf } from '@phosphor-icons/react/dist/ssr/CircleHalf'
import { Clock as PhClock } from '@phosphor-icons/react/dist/ssr/Clock'
import { ClockCounterClockwise as PhClockCounterClockwise } from '@phosphor-icons/react/dist/ssr/ClockCounterClockwise'
import { Cloud as PhCloud } from '@phosphor-icons/react/dist/ssr/Cloud'
import { CloudArrowUp as PhCloudArrowUp } from '@phosphor-icons/react/dist/ssr/CloudArrowUp'
import { Command as PhCommand } from '@phosphor-icons/react/dist/ssr/Command'
import { Confetti as PhConfetti } from '@phosphor-icons/react/dist/ssr/Confetti'
import { Copy as PhCopy } from '@phosphor-icons/react/dist/ssr/Copy'
import { Crown as PhCrown } from '@phosphor-icons/react/dist/ssr/Crown'
import { CursorClick as PhCursorClick } from '@phosphor-icons/react/dist/ssr/CursorClick'
import { Database as PhDatabase } from '@phosphor-icons/react/dist/ssr/Database'
import { Desktop as PhDesktop } from '@phosphor-icons/react/dist/ssr/Desktop'
import { DotsSixVertical as PhDotsSixVertical } from '@phosphor-icons/react/dist/ssr/DotsSixVertical'
import { DownloadSimple as PhDownloadSimple } from '@phosphor-icons/react/dist/ssr/DownloadSimple'
import { Envelope as PhEnvelope } from '@phosphor-icons/react/dist/ssr/Envelope'
import { EnvelopeOpen as PhEnvelopeOpen } from '@phosphor-icons/react/dist/ssr/EnvelopeOpen'
import { Eye as PhEye } from '@phosphor-icons/react/dist/ssr/Eye'
import { EyeSlash as PhEyeSlash } from '@phosphor-icons/react/dist/ssr/EyeSlash'
import { Eyedropper as PhEyedropper } from '@phosphor-icons/react/dist/ssr/Eyedropper'
import { File as PhFile } from '@phosphor-icons/react/dist/ssr/File'
import { FileArrowDown as PhFileArrowDown } from '@phosphor-icons/react/dist/ssr/FileArrowDown'
import { FileCode as PhFileCode } from '@phosphor-icons/react/dist/ssr/FileCode'
import { FileImage as PhFileImage } from '@phosphor-icons/react/dist/ssr/FileImage'
import { FileMagnifyingGlass as PhFileMagnifyingGlass } from '@phosphor-icons/react/dist/ssr/FileMagnifyingGlass'
import { FileText as PhFileText } from '@phosphor-icons/react/dist/ssr/FileText'
import { FileZip as PhFileZip } from '@phosphor-icons/react/dist/ssr/FileZip'
import { Files as PhFiles } from '@phosphor-icons/react/dist/ssr/Files'
import { Fingerprint as PhFingerprint } from '@phosphor-icons/react/dist/ssr/Fingerprint'
import { Flag as PhFlag } from '@phosphor-icons/react/dist/ssr/Flag'
import { FloppyDisk as PhFloppyDisk } from '@phosphor-icons/react/dist/ssr/FloppyDisk'
import { Folder as PhFolder } from '@phosphor-icons/react/dist/ssr/Folder'
import { FolderOpen as PhFolderOpen } from '@phosphor-icons/react/dist/ssr/FolderOpen'
import { FolderSimple as PhFolderSimple } from '@phosphor-icons/react/dist/ssr/FolderSimple'
import { Gauge as PhGauge } from '@phosphor-icons/react/dist/ssr/Gauge'
import { GearSix as PhGearSix } from '@phosphor-icons/react/dist/ssr/GearSix'
import { Gift as PhGift } from '@phosphor-icons/react/dist/ssr/Gift'
import { Globe as PhGlobe } from '@phosphor-icons/react/dist/ssr/Globe'
import { GridFour as PhGridFour } from '@phosphor-icons/react/dist/ssr/GridFour'
import { HardDrive as PhHardDrive } from '@phosphor-icons/react/dist/ssr/HardDrive'
import { HardDrives as PhHardDrives } from '@phosphor-icons/react/dist/ssr/HardDrives'
import { Hash as PhHash } from '@phosphor-icons/react/dist/ssr/Hash'
import { Hourglass as PhHourglass } from '@phosphor-icons/react/dist/ssr/Hourglass'
import { House as PhHouse } from '@phosphor-icons/react/dist/ssr/House'
import { Image as PhImage } from '@phosphor-icons/react/dist/ssr/Image'
import { ImageSquare as PhImageSquare } from '@phosphor-icons/react/dist/ssr/ImageSquare'
import { Info as PhInfo } from '@phosphor-icons/react/dist/ssr/Info'
import { Key as PhKey } from '@phosphor-icons/react/dist/ssr/Key'
import { Layout as PhLayout } from '@phosphor-icons/react/dist/ssr/Layout'
import { Lifebuoy as PhLifebuoy } from '@phosphor-icons/react/dist/ssr/Lifebuoy'
import { Lightning as PhLightning } from '@phosphor-icons/react/dist/ssr/Lightning'
import { LinkSimple as PhLinkSimple } from '@phosphor-icons/react/dist/ssr/LinkSimple'
import { List as PhList } from '@phosphor-icons/react/dist/ssr/List'
import { Lock as PhLock } from '@phosphor-icons/react/dist/ssr/Lock'
import { LockOpen as PhLockOpen } from '@phosphor-icons/react/dist/ssr/LockOpen'
import { MagicWand as PhMagicWand } from '@phosphor-icons/react/dist/ssr/MagicWand'
import { MagnifyingGlass as PhMagnifyingGlass } from '@phosphor-icons/react/dist/ssr/MagnifyingGlass'
import { Megaphone as PhMegaphone } from '@phosphor-icons/react/dist/ssr/Megaphone'
import { Minus as PhMinus } from '@phosphor-icons/react/dist/ssr/Minus'
import { Monitor as PhMonitor } from '@phosphor-icons/react/dist/ssr/Monitor'
import { Moon as PhMoon } from '@phosphor-icons/react/dist/ssr/Moon'
import { Note as PhNote } from '@phosphor-icons/react/dist/ssr/Note'
import { Package as PhPackage } from '@phosphor-icons/react/dist/ssr/Package'
import { Palette as PhPalette } from '@phosphor-icons/react/dist/ssr/Palette'
import { PaperPlaneRight as PhPaperPlaneRight } from '@phosphor-icons/react/dist/ssr/PaperPlaneRight'
import { Paperclip as PhPaperclip } from '@phosphor-icons/react/dist/ssr/Paperclip'
import { PenNib as PhPenNib } from '@phosphor-icons/react/dist/ssr/PenNib'
import { PencilSimple as PhPencilSimple } from '@phosphor-icons/react/dist/ssr/PencilSimple'
import { Phone as PhPhone } from '@phosphor-icons/react/dist/ssr/Phone'
import { PictureInPicture as PhPictureInPicture } from '@phosphor-icons/react/dist/ssr/PictureInPicture'
import { Play as PhPlay } from '@phosphor-icons/react/dist/ssr/Play'
import { PlayCircle as PhPlayCircle } from '@phosphor-icons/react/dist/ssr/PlayCircle'
import { Plugs as PhPlugs } from '@phosphor-icons/react/dist/ssr/Plugs'
import { Plus as PhPlus } from '@phosphor-icons/react/dist/ssr/Plus'
import { Printer as PhPrinter } from '@phosphor-icons/react/dist/ssr/Printer'
import { Prohibit as PhProhibit } from '@phosphor-icons/react/dist/ssr/Prohibit'
import { Pulse as PhPulse } from '@phosphor-icons/react/dist/ssr/Pulse'
import { PushPin as PhPushPin } from '@phosphor-icons/react/dist/ssr/PushPin'
import { PuzzlePiece as PhPuzzlePiece } from '@phosphor-icons/react/dist/ssr/PuzzlePiece'
import { Question as PhQuestion } from '@phosphor-icons/react/dist/ssr/Question'
import { Robot as PhRobot } from '@phosphor-icons/react/dist/ssr/Robot'
import { SealCheck as PhSealCheck } from '@phosphor-icons/react/dist/ssr/SealCheck'
import { ShareNetwork as PhShareNetwork } from '@phosphor-icons/react/dist/ssr/ShareNetwork'
import { Shield as PhShield } from '@phosphor-icons/react/dist/ssr/Shield'
import { ShieldCheck as PhShieldCheck } from '@phosphor-icons/react/dist/ssr/ShieldCheck'
import { ShieldWarning as PhShieldWarning } from '@phosphor-icons/react/dist/ssr/ShieldWarning'
import { SidebarSimple as PhSidebarSimple } from '@phosphor-icons/react/dist/ssr/SidebarSimple'
import { SignIn as PhSignIn } from '@phosphor-icons/react/dist/ssr/SignIn'
import { SignOut as PhSignOut } from '@phosphor-icons/react/dist/ssr/SignOut'
import { SlidersHorizontal as PhSlidersHorizontal } from '@phosphor-icons/react/dist/ssr/SlidersHorizontal'
import { Smiley as PhSmiley } from '@phosphor-icons/react/dist/ssr/Smiley'
import { Sparkle as PhSparkle } from '@phosphor-icons/react/dist/ssr/Sparkle'
import { SpeakerHigh as PhSpeakerHigh } from '@phosphor-icons/react/dist/ssr/SpeakerHigh'
import { SquaresFour as PhSquaresFour } from '@phosphor-icons/react/dist/ssr/SquaresFour'
import { Stack as PhStack } from '@phosphor-icons/react/dist/ssr/Stack'
import { Star as PhStar } from '@phosphor-icons/react/dist/ssr/Star'
import { Stethoscope as PhStethoscope } from '@phosphor-icons/react/dist/ssr/Stethoscope'
import { Sun as PhSun } from '@phosphor-icons/react/dist/ssr/Sun'
import { Table as PhTable } from '@phosphor-icons/react/dist/ssr/Table'
import { Tag as PhTag } from '@phosphor-icons/react/dist/ssr/Tag'
import { TextT as PhTextT } from '@phosphor-icons/react/dist/ssr/TextT'
import { Trash as PhTrash } from '@phosphor-icons/react/dist/ssr/Trash'
import { Trophy as PhTrophy } from '@phosphor-icons/react/dist/ssr/Trophy'
import { User as PhUser } from '@phosphor-icons/react/dist/ssr/User'
import { UserCheck as PhUserCheck } from '@phosphor-icons/react/dist/ssr/UserCheck'
import { UserCircle as PhUserCircle } from '@phosphor-icons/react/dist/ssr/UserCircle'
import { UserMinus as PhUserMinus } from '@phosphor-icons/react/dist/ssr/UserMinus'
import { UserPlus as PhUserPlus } from '@phosphor-icons/react/dist/ssr/UserPlus'
import { Users as PhUsers } from '@phosphor-icons/react/dist/ssr/Users'
import { UsersThree as PhUsersThree } from '@phosphor-icons/react/dist/ssr/UsersThree'
import { VideoCamera as PhVideoCamera } from '@phosphor-icons/react/dist/ssr/VideoCamera'
import { Wallet as PhWallet } from '@phosphor-icons/react/dist/ssr/Wallet'
import { Warning as PhWarning } from '@phosphor-icons/react/dist/ssr/Warning'
import { WarningCircle as PhWarningCircle } from '@phosphor-icons/react/dist/ssr/WarningCircle'
import { Wrench as PhWrench } from '@phosphor-icons/react/dist/ssr/Wrench'
import { X as PhX } from '@phosphor-icons/react/dist/ssr/X'
import { XCircle as PhXCircle } from '@phosphor-icons/react/dist/ssr/XCircle'
import type { Icon as PhIcon } from '@phosphor-icons/react/dist/lib/types'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'ref'> & { size?: number | string; strokeWidth?: number | string; absoluteStrokeWidth?: boolean; className?: string; style?: CSSProperties; color?: string }
export type LucideIcon = ComponentType<IconProps>
const fill = (I: PhIcon, name: string): LucideIcon => {
  const C = ({ size = 24, strokeWidth: _s, absoluteStrokeWidth: _a, className, ...rest }: IconProps) => { void _s; void _a; return <I size={size} weight="fill" className={`icon icon-${name}${className ? ` ${className}` : ''}`} {...(rest as object)} /> }
  C.displayName = name
  return C
}
export { Loader2 }
export const Activity = fill(PhPulse, 'Activity')
export const AlertCircle = fill(PhWarningCircle, 'AlertCircle')
export const AlertTriangle = fill(PhWarning, 'AlertTriangle')
export const Archive = fill(PhArchive, 'Archive')
export const ArrowDown = fill(PhArrowDown, 'ArrowDown')
export const ArrowDownUp = fill(PhArrowsDownUp, 'ArrowDownUp')
export const ArrowLeft = fill(PhArrowLeft, 'ArrowLeft')
export const ArrowRight = fill(PhArrowRight, 'ArrowRight')
export const ArrowUp = fill(PhArrowUp, 'ArrowUp')
export const BadgeCheck = fill(PhSealCheck, 'BadgeCheck')
export const Ban = fill(PhProhibit, 'Ban')
export const BarChart3 = fill(PhChartBar, 'BarChart3')
export const Bell = fill(PhBell, 'Bell')
export const BellOff = fill(PhBellSlash, 'BellOff')
export const BookOpen = fill(PhBookOpen, 'BookOpen')
export const Bot = fill(PhRobot, 'Bot')
export const Briefcase = fill(PhBriefcase, 'Briefcase')
export const CalendarClock = fill(PhCalendarDots, 'CalendarClock')
export const CalendarDays = fill(PhCalendarBlank, 'CalendarDays')
export const CalendarX2 = fill(PhCalendarX, 'CalendarX2')
export const Check = fill(PhCheck, 'Check')
export const CheckCheck = fill(PhChecks, 'CheckCheck')
export const CheckCircle2 = fill(PhCheckCircle, 'CheckCircle2')
export const ChevronDown = fill(PhCaretDown, 'ChevronDown')
export const ChevronLeft = fill(PhCaretLeft, 'ChevronLeft')
export const ChevronRight = fill(PhCaretRight, 'ChevronRight')
export const CircleHelp = fill(PhQuestion, 'CircleHelp')
export const Clock = fill(PhClock, 'Clock')
export const Clock3 = fill(PhClock, 'Clock3')
export const Cloud = fill(PhCloud, 'Cloud')
export const Command = fill(PhCommand, 'Command')
export const Contrast = fill(PhCircleHalf, 'Contrast')
export const Copy = fill(PhCopy, 'Copy')
export const CornerDownLeft = fill(PhArrowElbowDownLeft, 'CornerDownLeft')
export const Crown = fill(PhCrown, 'Crown')
export const Database = fill(PhDatabase, 'Database')
export const Download = fill(PhDownloadSimple, 'Download')
export const ExternalLink = fill(PhArrowSquareOut, 'ExternalLink')
export const Eye = fill(PhEye, 'Eye')
export const EyeOff = fill(PhEyeSlash, 'EyeOff')
export const File = fill(PhFile, 'File')
export const FileArchive = fill(PhFileZip, 'FileArchive')
export const FileBarChart = fill(PhFileText, 'FileBarChart')
export const FileCode2 = fill(PhFileCode, 'FileCode2')
export const FileDown = fill(PhFileArrowDown, 'FileDown')
export const FileImage = fill(PhFileImage, 'FileImage')
export const FileSearch = fill(PhFileMagnifyingGlass, 'FileSearch')
export const FileStack = fill(PhFiles, 'FileStack')
export const FileText = fill(PhFileText, 'FileText')
export const Fingerprint = fill(PhFingerprint, 'Fingerprint')
export const Flag = fill(PhFlag, 'Flag')
export const Folder = fill(PhFolder, 'Folder')
export const FolderArchive = fill(PhFolderSimple, 'FolderArchive')
export const FolderOpen = fill(PhFolderOpen, 'FolderOpen')
export const Gauge = fill(PhGauge, 'Gauge')
export const Gift = fill(PhGift, 'Gift')
export const Globe = fill(PhGlobe, 'Globe')
export const GripVertical = fill(PhDotsSixVertical, 'GripVertical')
export const HardDrive = fill(PhHardDrive, 'HardDrive')
export const HardDriveDownload = fill(PhHardDrives, 'HardDriveDownload')
export const Hash = fill(PhHash, 'Hash')
export const History = fill(PhClockCounterClockwise, 'History')
export const Home = fill(PhHouse, 'Home')
export const Hourglass = fill(PhHourglass, 'Hourglass')
export const Image = fill(PhImage, 'Image')
export const ImageIcon = fill(PhImage, 'ImageIcon')
export const ImagePlus = fill(PhImageSquare, 'ImagePlus')
export const Info = fill(PhInfo, 'Info')
export const KeyRound = fill(PhKey, 'KeyRound')
export const Layers = fill(PhStack, 'Layers')
export const LayoutDashboard = fill(PhSquaresFour, 'LayoutDashboard')
export const LayoutGrid = fill(PhGridFour, 'LayoutGrid')
export const LayoutTemplate = fill(PhLayout, 'LayoutTemplate')
export const LifeBuoy = fill(PhLifebuoy, 'LifeBuoy')
export const Link2 = fill(PhLinkSimple, 'Link2')
export const Lock = fill(PhLock, 'Lock')
export const LockOpen = fill(PhLockOpen, 'LockOpen')
export const LogIn = fill(PhSignIn, 'LogIn')
export const LogOut = fill(PhSignOut, 'LogOut')
export const Mail = fill(PhEnvelope, 'Mail')
export const MailCheck = fill(PhEnvelopeOpen, 'MailCheck')
export const Maximize2 = fill(PhArrowsOut, 'Maximize2')
export const Megaphone = fill(PhMegaphone, 'Megaphone')
export const Menu = fill(PhList, 'Menu')
export const MessageCircle = fill(PhChatCircle, 'MessageCircle')
export const MessageSquarePlus = fill(PhChatCenteredText, 'MessageSquarePlus')
export const Minimize2 = fill(PhArrowsIn, 'Minimize2')
export const Minus = fill(PhMinus, 'Minus')
export const Monitor = fill(PhMonitor, 'Monitor')
export const MonitorCheck = fill(PhDesktop, 'MonitorCheck')
export const Moon = fill(PhMoon, 'Moon')
export const MousePointerClick = fill(PhCursorClick, 'MousePointerClick')
export const Package = fill(PhPackage, 'Package')
export const PackageSearch = fill(PhPackage, 'PackageSearch')
export const Palette = fill(PhPalette, 'Palette')
export const PanelLeftClose = fill(PhSidebarSimple, 'PanelLeftClose')
export const Paperclip = fill(PhPaperclip, 'Paperclip')
export const PartyPopper = fill(PhConfetti, 'PartyPopper')
export const PenTool = fill(PhPenNib, 'PenTool')
export const Pencil = fill(PhPencilSimple, 'Pencil')
export const Phone = fill(PhPhone, 'Phone')
export const PictureInPicture2 = fill(PhPictureInPicture, 'PictureInPicture2')
export const Pin = fill(PhPushPin, 'Pin')
export const Pipette = fill(PhEyedropper, 'Pipette')
export const Play = fill(PhPlay, 'Play')
export const PlayCircle = fill(PhPlayCircle, 'PlayCircle')
export const Plus = fill(PhPlus, 'Plus')
export const Printer = fill(PhPrinter, 'Printer')
export const Puzzle = fill(PhPuzzlePiece, 'Puzzle')
export const RefreshCcw = fill(PhArrowsCounterClockwise, 'RefreshCcw')
export const RefreshCw = fill(PhArrowsClockwise, 'RefreshCw')
export const Replace = fill(PhArrowsLeftRight, 'Replace')
export const Reply = fill(PhArrowBendUpLeft, 'Reply')
export const RotateCcw = fill(PhArrowCounterClockwise, 'RotateCcw')
export const Save = fill(PhFloppyDisk, 'Save')
export const Scaling = fill(PhArrowsOutSimple, 'Scaling')
export const Search = fill(PhMagnifyingGlass, 'Search')
export const Send = fill(PhPaperPlaneRight, 'Send')
export const Settings2 = fill(PhGearSix, 'Settings2')
export const Share2 = fill(PhShareNetwork, 'Share2')
export const Shield = fill(PhShield, 'Shield')
export const ShieldAlert = fill(PhShieldWarning, 'ShieldAlert')
export const ShieldCheck = fill(PhShieldCheck, 'ShieldCheck')
export const SlidersHorizontal = fill(PhSlidersHorizontal, 'SlidersHorizontal')
export const Smile = fill(PhSmiley, 'Smile')
export const Sparkles = fill(PhSparkle, 'Sparkles')
export const Star = fill(PhStar, 'Star')
export const Stethoscope = fill(PhStethoscope, 'Stethoscope')
export const StickyNote = fill(PhNote, 'StickyNote')
export const Sun = fill(PhSun, 'Sun')
export const Table2 = fill(PhTable, 'Table2')
export const Tags = fill(PhTag, 'Tags')
export const Trash2 = fill(PhTrash, 'Trash2')
export const Trophy = fill(PhTrophy, 'Trophy')
export const Type = fill(PhTextT, 'Type')
export const Undo2 = fill(PhArrowUUpLeft, 'Undo2')
export const Unplug = fill(PhPlugs, 'Unplug')
export const UploadCloud = fill(PhCloudArrowUp, 'UploadCloud')
export const User = fill(PhUser, 'User')
export const UserCheck = fill(PhUserCheck, 'UserCheck')
export const UserMinus = fill(PhUserMinus, 'UserMinus')
export const UserPlus = fill(PhUserPlus, 'UserPlus')
export const UserRound = fill(PhUserCircle, 'UserRound')
export const UserX = fill(PhUserMinus, 'UserX')
export const Users = fill(PhUsers, 'Users')
export const UsersRound = fill(PhUsersThree, 'UsersRound')
export const Video = fill(PhVideoCamera, 'Video')
export const Volume2 = fill(PhSpeakerHigh, 'Volume2')
export const Wallet = fill(PhWallet, 'Wallet')
export const Wand2 = fill(PhMagicWand, 'Wand2')
export const Wrench = fill(PhWrench, 'Wrench')
export const X = fill(PhX, 'X')
export const XCircle = fill(PhXCircle, 'XCircle')
export const Zap = fill(PhLightning, 'Zap')
