export type Lang = 'ko' | 'en';
/** [Korean, English] */
const T = {
  tagline: ['나만의 이미지 퍼즐', 'Jigsaws from your own pictures'],
  home: ['홈', 'Home'], library: ['보관함', 'Library'], records: ['기록', 'Records'], settings: ['설정', 'Settings'],
  heroTitle: ['오늘은 어떤 사진을\n맞춰 볼까요?', 'Which picture will you\npiece together today?'],
  heroSub: ['사진을 고르면 진짜 직소 퍼즐처럼 잘라 드려요. 사진은 이 기기 밖으로 나가지 않아요.', 'Choose a picture and it is cut like a real jigsaw. It never leaves this device.'],
  pickPhoto: ['내 사진 고르기', 'Choose a picture'], camera: ['사진 찍기', 'Take a photo'], random: ['아무 그림이나', 'Surprise me'], openFile: ['퍼즐 파일 열기', 'Open puzzle file'],
  dropHere: ['여기에 놓으면 퍼즐이 돼요', 'Drop it here to make a puzzle'],
  resume: ['이어 하기', 'Continue'], today: ['오늘의 퍼즐', 'Puzzle of the day'], todayDone: ['오늘 완성했어요', 'Solved today'], todayNote: ['모두 같은 그림, 같은 조각 · 64조각', 'Same picture, same cut for everyone · 64 pieces'],
  streak: ['{n}일 연속', '{n}-day streak'], pictures: ['그림 고르기', 'Pick a picture'], start: ['퍼즐 시작', 'Start puzzle'], play: ['맞추기', 'Play'],
  pieces: ['{n}조각', '{n} pieces'], piecesWord: ['조각', 'pieces'], done: ['완료', 'Done'], cancel: ['취소', 'Cancel'], close: ['닫기', 'Close'], back: ['뒤로', 'Back'], next: ['다음', 'Next'], remove: ['삭제', 'Delete'],
  editTitle: ['사진 다듬기', 'Prepare the picture'], whole: ['원본 그대로', 'Whole picture'], crop: ['잘라서 쓰기', 'Crop'], turnL: ['왼쪽으로 돌리기', 'Turn left'], turnR: ['오른쪽으로 돌리기', 'Turn right'],
  ratioFree: ['자유', 'Free'], otherPhoto: ['다른 사진', 'Another picture'],
  loading: ['사진을 여는 중', 'Opening the picture'], converting: ['HEIC 사진을 변환하는 중', 'Converting the HEIC photo'], cutting: ['조각을 자르는 중', 'Cutting the pieces'],
  errType: ['이 형식은 열 수 없어요. JPG, PNG, WebP, HEIC 사진을 골라 주세요.', 'This format cannot be opened. Choose a JPG, PNG, WebP or HEIC picture.'],
  errBroken: ['파일이 손상되었거나 끝까지 저장되지 않았어요. 다른 사진을 골라 주세요.', 'The file is damaged or incomplete. Choose another picture.'],
  errHuge: ['사진이 너무 커요. 1억 2천만 화소 이하로 줄여 주세요.', 'The picture is too large. Reduce it to 120 megapixels or less.'],
  errEmpty: ['빈 파일이에요.', 'The file is empty.'], errSmall: ['사진이 너무 작아요. 가로세로 32픽셀이 넘어야 해요.', 'The picture is too small. It needs more than 32 pixels per side.'],
  errFile: ['퍼즐 파일을 읽을 수 없어요. 파일이 끝까지 전송되었는지 확인해 주세요.', 'The puzzle file cannot be read. Check that it was sent completely.'],
  errNet: ['인터넷 연결이 없어 이 그림을 받지 못했어요. 연결된 뒤 다시 골라 주세요.', 'No internet connection, so this picture could not be loaded. Try again when you are online.'],
  errGl: ['이 브라우저에서는 게임 화면을 그릴 수 없어요. WebGL2를 지원하는 최신 브라우저로 열어 주세요.', 'This browser cannot draw the game. Open it in a current browser with WebGL2.'],
  errFull: ['저장 공간이 부족해서 지금은 저장되지 않아요. 보관함에서 끝난 퍼즐을 지우거나 파일로 내보내 주세요.', 'Storage is full, so progress is not being saved. Delete old puzzles in the library or export this one.'],
  errBlocked: ['이 브라우저가 저장을 막고 있어요. 창을 닫으면 진행 기록이 사라집니다.', 'This browser blocks storage. Progress is lost when the window closes.'],
  errMissing: ['저장된 퍼즐을 찾을 수 없어요.', 'The saved puzzle was not found.'],
  setupTitle: ['난이도', 'Difficulty'], howMany: ['몇 조각으로 자를까요?', 'How many pieces?'], custom: ['직접', 'Custom'],
  d9: ['입문', 'Starter'], d25: ['쉬움', 'Easy'], d64: ['보통', 'Normal'], d100: ['어려움', 'Hard'], d256: ['전문가', 'Expert'], d500: ['마스터', 'Master'],
  rowsNote: ['{r}줄 · 한 줄에 {c}조각', '{r} rows of {c}'], tinyNote: ['사진 화소에 비해 조각이 많아요. 확대하면 흐려 보일 수 있어요.', 'Many pieces for this picture size. It may look soft when zoomed in.'],
  rotation: ['조각 회전', 'Rotation'], rNone: ['없음', 'Off'], rQuarter: ['90°', '90°'], rEighth: ['45°', '45°'], rFree: ['자유', 'Free'],
  shape: ['조각 모양', 'Piece shape'], sClassic: ['클래식', 'Classic'], sOrganic: ['물결', 'Wavy'], sAngular: ['각진', 'Angular'], complexity: ['모양 변화', 'Variation'], cLow: ['단정하게', 'Tidy'], cMid: ['적당히', 'Medium'], cHigh: ['제멋대로', 'Wild'],
  mode: ['방식', 'Mode'], mFree: ['느긋하게', 'Relaxed'], mChallenge: ['기록 도전', 'Challenge'], mTimed: ['시간 제한', 'Timed'],
  mFreeNote: ['시간 압박 없이 힌트도 마음껏 써요.', 'No pressure, hints whenever you like.'], mChallengeNote: ['힌트와 원본 보기 없이 최고 기록에 도전해요.', 'No hints, no reference picture. Beat your best time.'], mTimedNote: ['정한 시간 안에 완성해요.', 'Finish before the clock runs out.'],
  minutes: ['{n}분', '{n} min'], startAt: ['조각 두는 곳', 'Pieces start'], onTable: ['테이블에 흩기', 'On the table'], inTray: ['트레이에 담기', 'In the tray'],
  more: ['세부 설정', 'More options'], tolerance: ['맞물림 판정', 'Snap distance'], tStrict: ['정밀', 'Precise'], tNormal: ['보통', 'Normal'], tLoose: ['넉넉', 'Generous'],
  boardSnap: ['제자리에 놓으면 고정', 'Lock pieces placed correctly'], boardSnapNote: ['이웃 조각이 없어도 정확한 자리에 붙어요.', 'Pieces stick to their exact place even without neighbours.'],
  useHints: ['힌트 사용', 'Hints'], usePreview: ['원본 보기 사용', 'Reference picture'], useClock: ['시간 표시', 'Show the clock'], guide: ['판에 밑그림 깔기', 'Ghost picture on the board'],
  hint: ['힌트', 'Hint'], preview: ['원본 보기', 'Reference'], undo: ['되돌리기', 'Undo'], redo: ['다시 하기', 'Redo'], rotL: ['왼쪽 회전', 'Rotate left'], rotR: ['오른쪽 회전', 'Rotate right'], fit: ['전체 보기', 'Fit'], zoomIn: ['확대', 'Zoom in'], zoomOut: ['축소', 'Zoom out'],
  rimOnly: ['테두리만', 'Edges only'], tray: ['트레이', 'Tray'], menu: ['메뉴', 'Menu'], shuffle: ['다시 섞기', 'Shuffle'], tidy: ['가지런히 정렬', 'Tidy up'], allIn: ['트레이에 모두 담기', 'All into the tray'], allOut: ['테이블에 모두 꺼내기', 'All onto the table'],
  table: ['테이블 색', 'Table colour'], fullscreen: ['전체 화면', 'Full screen'], sharePuzzle: ['친구에게 보내기', 'Send to a friend'], restart: ['새로 잘라 다시 시작', 'Restart with a new cut'], leave: ['저장하고 나가기', 'Save and leave'],
  restartAsk: ['지금까지 맞춘 조각이 사라지고 새 모양으로 다시 잘려요.', 'Your progress is discarded and the picture is cut into new shapes.'], restartYes: ['다시 시작', 'Restart'],
  trayEmpty: ['트레이가 비었어요', 'The tray is empty'], trayEmptyRim: ['남은 테두리 조각이 없어요', 'No edge pieces left'],
  timeUp: ['시간이 다 됐어요', 'Time is up'], timeUpNote: ['{p}%까지 맞췄어요. 시간 제한 없이 이어서 할 수도 있어요.', 'You reached {p}%. You can also continue without the limit.'], keepGoing: ['제한 없이 계속', 'Continue without limit'],
  solved: ['완성!', 'Complete!'], newBest: ['새 최고 기록', 'New best time'], time: ['시간', 'Time'], moves: ['이동', 'Moves'], hintsUsed: ['힌트', 'Hints'], joins: ['연결', 'Joins'],
  download: ['그림 저장', 'Save picture'], again: ['새 조각으로 다시', 'Again, new cut'], compare: ['원본과 비교', 'Compare'], compareNote: ['맞춘 퍼즐과 원본의 픽셀 차이: {d} · 빈틈 {m} · 겹침 {t}', 'Pixels that differ from the original: {d} · gaps {m} · overlaps {t}'], comparing: ['픽셀을 비교하는 중', 'Comparing pixels'], assembled: ['맞춘 퍼즐', 'Assembled'], original: ['원본', 'Original'],
  sendTitle: ['친구에게 보내기', 'Send to a friend'], sendNote: ['퍼즐 파일에는 사진이 그대로 들어 있어요. 믿을 수 있는 사람에게만 보내 주세요. 서버에는 올라가지 않아요.', 'The puzzle file contains the picture itself, so send it only to people you trust. Nothing is uploaded to a server.'],
  sendCut: ['이 조각 그대로', 'This exact cut'], sendCutNote: ['친구도 똑같이 잘린 퍼즐을 맞춰요.', 'Your friend solves the same pieces.'], sendPic: ['그림과 설정만', 'Picture and settings'], sendPicNote: ['열 때마다 새 모양으로 잘려요.', 'Cut differently every time it is opened.'], sendProgress: ['진행 상황까지', 'With my progress'], sendProgressNote: ['다른 기기에서 이어 하거나 백업할 때 써요.', 'To continue on another device, or as a backup.'],
  sendLink: ['링크 복사', 'Copy link'], sendLinkNote: ['기본 그림은 파일 없이 링크로 보낼 수 있어요.', 'Built-in pictures can be sent as a link.'], copied: ['링크를 복사했어요', 'Link copied'], exported: ['파일로 저장했어요', 'File saved'],
  inProgress: ['맞추는 중', 'In progress'], gallery: ['완성한 퍼즐', 'Finished'], noGames: ['진행 중인 퍼즐이 없어요. 사진을 하나 골라 시작해 보세요.', 'No puzzles in progress. Choose a picture to begin.'], noFinished: ['완성한 퍼즐이 여기에 걸려요.', 'Finished puzzles are displayed here.'],
  deleteAsk: ['이 퍼즐을 지울까요? 되돌릴 수 없어요.', 'Delete this puzzle? This cannot be undone.'],
  bests: ['최고 기록', 'Best times'], noBest: ['아직 없음', 'None yet'], withRot: ['회전 있음', 'With rotation'], noRot: ['회전 없음', 'No rotation'], totals: ['지금까지', 'So far'], totalSolved: ['완성', 'Solved'], totalPieces: ['맞춘 조각', 'Pieces placed'], totalTime: ['즐긴 시간', 'Time played'], achievements: ['업적', 'Achievements'],
  sound: ['소리', 'Sound'], volMaster: ['전체 음량', 'Overall'], volFx: ['효과음', 'Effects'], volMusic: ['배경음악', 'Music'], mute: ['음소거', 'Mute'], haptics: ['진동', 'Vibration'], tryIt: ['들어 보기', 'Listen'],
  display: ['화면', 'Display'], theme: ['밝기', 'Appearance'], thAuto: ['자동', 'Auto'], thLight: ['밝게', 'Light'], thDark: ['어둡게', 'Dark'], language: ['언어', 'Language'], quality: ['그래픽', 'Graphics'], qHigh: ['고품질', 'High'], qLow: ['가볍게', 'Light'], qualityNote: ['가볍게로 바꾸면 그림자와 해상도를 줄여 느린 기기에서도 부드러워요.', 'Light drops shadows and resolution to stay smooth on slower devices.'],
  calm: ['움직임 줄이기', 'Reduce motion'], touchAid: ['손가락에 가린 조각 띄워 보기', 'Show pieces hidden by the finger'], touchAidNote: ['조각을 손가락 위로 살짝 띄우고, 작을 때는 돋보기를 보여 줘요.', 'Lifts the piece above your finger and shows a magnifier when it is small.'],
  data: ['내 기기에 저장된 것', 'Stored on this device'], dataNote: ['사진과 진행 기록은 이 기기의 브라우저 저장소에만 있어요. 계정도, 서버도, 분석 도구도 없어요.', 'Pictures and progress live only in this browser’s storage. There is no account, server or analytics.'], used: ['{u} 사용 중', '{u} used'], wipe: ['모두 지우기', 'Delete everything'], wipeAsk: ['진행 중인 퍼즐, 완성 기록, 사진이 모두 지워져요. 되돌릴 수 없어요.', 'All puzzles in progress, finished records and pictures are deleted. This cannot be undone.'],
  about: ['만든 재료', 'Credits'], licenses: ['라이선스 전문 보기', 'Read all licences'], aboutNote: ['명화: The Metropolitan Museum of Art 오픈 액세스(CC0). 글꼴: Jua, Pretendard(SIL OFL). 소리와 음악은 이 게임이 직접 합성합니다.', 'Artworks: The Metropolitan Museum of Art, Open Access (CC0). Fonts: Jua, Pretendard (SIL OFL). Sound and music are synthesised by the game.'],
  install: ['앱으로 설치', 'Install as an app'], keys: ['키보드', 'Keyboard'], keysNote: ['Q·E 회전, 휠 확대, 조각을 든 채 휠 회전, H 힌트, Space 원본, F 전체 보기, T 트레이, B 테두리, Ctrl+Z 되돌리기', 'Q/E rotate, wheel zoom, wheel while holding rotates, H hint, Space reference, F fit, T tray, B edges, Ctrl+Z undo'],
  coachDrag: ['조각을 끌어 이웃 조각 옆에 놓아 보세요', 'Drag a piece next to its neighbour'], coachRotate: ['조각을 톡 눌러 고른 뒤 돌려 보세요', 'Tap a piece to select it, then turn it'],
  a_first: ['첫 조각', 'First piece'], a_firstD: ['퍼즐 하나 완성', 'Finish a puzzle'], a_five: ['손에 익었어요', 'Getting the hang of it'], a_fiveD: ['퍼즐 5개 완성', 'Finish 5 puzzles'], a_many: ['퍼즐 서랍', 'Puzzle drawer'], a_manyD: ['퍼즐 25개 완성', 'Finish 25 puzzles'],
  a_100: ['백 조각', 'One hundred'], a_100D: ['100조각 이상 완성', 'Finish 100 pieces or more'], a_256: ['주말의 책상', 'Weekend table'], a_256D: ['256조각 이상 완성', 'Finish 256 pieces or more'], a_500: ['거실 바닥', 'Living-room floor'], a_500D: ['500조각 이상 완성', 'Finish 500 pieces or more'], a_1000: ['천 조각', 'One thousand'], a_1000D: ['1,000조각 이상 완성', 'Finish 1,000 pieces or more'],
  a_turn: ['빙글', 'Turnaround'], a_turnD: ['회전 퍼즐 완성', 'Finish with rotation on'], a_free: ['각도기 없이', 'No protractor'], a_freeD: ['자유 회전 64조각 이상 완성', 'Finish 64+ pieces with free rotation'], a_pure: ['혼자 힘으로', 'All by myself'], a_pureD: ['힌트 없이 64조각 이상 완성', 'Finish 64+ pieces without hints'],
  a_quick: ['잰손', 'Quick hands'], a_quickD: ['25조각을 3분 안에 완성', 'Finish 25 pieces within 3 minutes'], a_own: ['내 이야기', 'My own story'], a_ownD: ['내 사진으로 완성', 'Finish one of your own pictures'], a_daily: ['오늘도', 'Today, too'], a_dailyD: ['오늘의 퍼즐 완성', 'Finish a puzzle of the day'], a_week: ['일주일', 'A whole week'], a_weekD: ['오늘의 퍼즐 7일 연속', 'Seven daily puzzles in a row'],
  a_museum: ['작은 미술관', 'Small museum'], a_museumD: ['기본 그림 6점 완성', 'Finish 6 built-in pictures'], a_hours: ['시간 가는 줄 몰랐네', 'Lost track of time'], a_hoursD: ['모두 합쳐 10시간', '10 hours in total'],
  unlocked: ['새 업적', 'Achievement'],
} as const satisfies Record<string, readonly [string, string]>;
export type Key = keyof typeof T;
let lang: Lang = 'ko';
export const setLang = (l: Lang) => { lang = l; document.documentElement.lang = l; };
export const getLang = () => lang;
export function t(k: Key, v?: Record<string, string | number>): string {
  let s: string = T[k][lang === 'ko' ? 0 : 1];
  if (v) for (const [n, x] of Object.entries(v)) s = s.replace(`{${n}}`, String(x));
  return s;
}
export const allText = () => Object.values(T).flat().join('');
