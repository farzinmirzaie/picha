/**
 * Copy for /majesty, apart from content.ts so that the page's script does not
 * download the prose of the whole site. content.ts passes it on.
 */
// ---------------------------------------------------------------------------
// Meet Her Majesty (/majesty): the 3D audience. Used at build and by the client
// script (her replies when touched). `acts` ids are PichaAct in src/three/picha.
// ---------------------------------------------------------------------------
export type MajestyActId =
  | 'sit' | 'walk' | 'play' | 'lie' | 'loaf' | 'groom' | 'yawn' | 'stretch' | 'knead' | 'sleep' | 'stand';
/** things to do with her: StageGame in src/three/stage.ts */
export type MajestyGameId = 'call' | 'treat' | 'ball' | 'feather' | 'laser' | 'throne' | 'post';
export type MajestyLayerId = 'muscles' | 'deep' | 'bones' | 'organs' | 'vessels' | 'nerves';

export interface MajestyCopy {
  metaTitle: string;
  metaDescription: string;
  kicker: string;
  title: string;
  /** short mobile app-bar label */
  appTitle: string;
  blurb: string;
  /** describes the 3D view to screen readers */
  sceneLabel: string;
  /** the first visit: how it works, in one line */
  hint: string;
  welcomeBack: string;
  loading: string;
  loadingNote: string;
  failed: { noGraphics: string; other: string; retry: string };
  requestsLabel: string;
  acts: Record<MajestyActId, string>;
  gamesLabel: string;
  games: Record<MajestyGameId, string>;
  featherHint: string;
  laserHint: string;
  closeUp: string;
  paws: string;
  sound: string;
  /** vibration on phones that have it: her purr, her steps, the ball */
  buzz: string;
  freeCam: string;
  freeHintTouch: string;
  freeHintKeys: string;
  inside: string;
  insideLabel: string;
  layers: Record<MajestyLayerId, string>;
  insideLoading: string;
  insideHint: string;
  insideFailed: string;
  /** which system a tapped part belongs to; part names themselves stay in the anatomical English/Latin */
  systems: Record<'bone' | 'muscle' | 'organ' | 'artery' | 'vein' | 'nerve' | 'ligament' | 'pad', string>;
  /** what she lets you know, by where you touched */
  says: Record<
    | 'purr' | 'head' | 'back' | 'hips' | 'belly' | 'paw' | 'tail' | 'chin' | 'enough'
    | 'go' | 'coming' | 'ignored' | 'here' | 'treat' | 'bored'
    | 'throne' | 'post' | 'box' | 'basket' | 'bowls' | 'throned' | 'scratched',
    string[]
  >;
}

const majestyCopy: Record<string, MajestyCopy> = {
  en: {
    metaTitle: 'Meet Her Majesty · Picha 🐾',
    metaDescription:
      'An audience with Picha in 3D: stroke her, throw the yarn, bring treats, and ask politely for a sit, a stretch or a nap.',
    kicker: 'By appointment only',
    title: 'Meet Her Majesty',
    appTitle: 'Her Majesty',
    blurb:
      'A private audience, in three dimensions. She is built to her own measurements and does as she pleases. You may make requests.',
    sceneLabel: 'Picha in 3D, on the rug in her playroom',
    hint: 'Stroke her, flick the yarn, or tap the rug.',
    welcomeBack: 'Ah, you again. She pretends not to remember.',
    loading: 'Her Majesty is getting dressed',
    loadingNote: 'Every hair is placed by paw.',
    failed: {
      noGraphics: 'This browser cannot draw in 3D right now, so she is not receiving visitors here. Try another browser or device.',
      other: 'The audience was cut short. Check the connection and ask again.',
      retry: 'Ask again',
    },
    requestsLabel: 'Requests she may consider',
    acts: {
      sit: 'Sit', walk: 'Walk', play: 'Pounce', lie: 'Lie down', loaf: 'Loaf', groom: 'Wash',
      yawn: 'Yawn', stretch: 'Stretch', knead: 'Knead', sleep: 'Nap', stand: 'Stand',
    },
    gamesLabel: 'Ways to amuse her',
    games: { call: 'Call her', treat: 'Treat', ball: 'Yarn', feather: 'Feather', laser: 'Red dot', throne: 'Throne', post: 'Scratch' },
    featherHint: 'Move the feather. She is considering it.',
    laserHint: 'Drag the red dot across the floor. She has jurisdiction over it.',
    closeUp: 'Close-up',
    paws: 'Paw pads',
    sound: 'Purring and small sounds',
    buzz: 'Feel her: vibration',
    freeCam: 'Free camera',
    freeHintTouch: 'The camera is yours. Drag to turn, two fingers to move and zoom, double-tap to look closer.',
    freeHintKeys: 'The camera is yours. Drag to turn, right-drag to move, scroll to zoom, double-click to look closer. W A S D and the arrows also work.',
    inside: 'Look inside',
    insideLabel: 'What is under the coat',
    layers: { muscles: 'Muscles', deep: 'Deep muscles', bones: 'Bones', organs: 'Organs', vessels: 'Vessels', nerves: 'Nerves' },
    insideLoading: 'Fetching the royal records…',
    insideHint: 'Tap any part to learn its name. Drag to turn her.',
    insideFailed: 'The records did not arrive. Check the connection and try again.',
    systems: {
      bone: 'Bone', muscle: 'Muscle', organ: 'Organ', artery: 'Artery', vein: 'Vein', nerve: 'Nerve',
      ligament: 'Ligament or cartilage', pad: 'Paw pad',
    },
    says: {
      purr: ['Permission granted. Continue.', 'She is purring. Do not get used to it.', 'Acceptable technique.'],
      head: ['The royal forehead. Proceed.', 'Yes. There.'],
      back: ['Noted. Keep going.', 'Your application is under review.'],
      hips: ['Correct spot. Employee of the month.'],
      belly: ['It was a trap. It is always a trap.', 'You were warned by nobody. That is on you.'],
      paw: ['That paw is private.', 'Paws are not a public service.'],
      tail: ['The tail is decorative. Hands off.', 'She noticed. She will remember.'],
      chin: ['Under the chin. You have been trained well.', 'Yes. The chin. Nobody move.'],
      enough: ['That is enough. She will let you know when.', 'Session over. The tail has spoken.'],
      go: ['She was going there anyway.', 'Relocating. Her own idea, naturally.'],
      coming: ['She is coming. Coincidentally.', 'Summons received. Arriving at her own pace.'],
      ignored: ['She heard you. That is all.', 'Your call is important to her. Please hold.'],
      here: ['She is already here. What is it?', 'You called. She yawned.'],
      treat: ['Acceptable. Where is the next one?', 'Tribute received.'],
      bored: ['The yarn is dismissed.', 'She has defeated it. Moving on.'],
      throne: ['The throne. You may dust it.', 'That seat is taken, even when it is empty.'],
      post: ['The scratching post. The sofa was busy.', 'Her lookout. She files reports from up there.'],
      box: ['It came with something in it. The box is better.', 'Prime real estate. One room, open roof.'],
      basket: ['The royal wool reserve.', 'Yarn, awaiting trial.'],
      bowls: ['The bowl is half empty. This is an emergency.', 'Dinner is late. It is always late.'],
      throned: ['She is seated. Court is in session.', 'Seated. You may stand.'],
      scratched: ['Post inspected. It will need replacing soon.', 'Nails done. The staff may sweep up.'],
    },
  },
  ms: {
    metaTitle: 'Menghadap Tuan Puteri · Picha 🐾',
    metaDescription:
      'Sesi menghadap Picha dalam 3D: belai dia, baling bola benang, bawa snek, dan minta dengan sopan supaya dia duduk, menggeliat atau tidur sekejap.',
    kicker: 'Dengan temu janji sahaja',
    title: 'Menghadap Tuan Puteri',
    appTitle: 'Tuan Puteri',
    blurb:
      'Sesi menghadap secara peribadi, dalam tiga dimensi. Dia dibina mengikut ukurannya sendiri dan berbuat sesuka hati. Anda boleh mengemukakan permohonan.',
    sceneLabel: 'Picha dalam 3D, di atas permaidani di bilik mainannya',
    hint: 'Usap dia, jentik bola benang, atau ketik permaidani supaya dia ke situ.',
    welcomeBack: 'Oh, anda lagi. Dia pura-pura tidak ingat.',
    loading: 'Tuan Puteri sedang bersiap',
    loadingNote: 'Setiap helai bulu disusun dengan tapak kaki.',
    failed: {
      noGraphics: 'Pelayar ini tidak dapat melukis 3D buat masa ini, jadi dia tidak menerima tetamu di sini. Cuba pelayar atau peranti lain.',
      other: 'Sesi menghadap terputus. Semak sambungan dan mohon semula.',
      retry: 'Mohon semula',
    },
    requestsLabel: 'Permohonan yang mungkin dia pertimbangkan',
    acts: {
      sit: 'Duduk', walk: 'Berjalan', play: 'Terkam', lie: 'Baring', loaf: 'Jadi roti', groom: 'Bersihkan diri',
      yawn: 'Menguap', stretch: 'Menggeliat', knead: 'Menguli', sleep: 'Tidur sekejap', stand: 'Berdiri',
    },
    gamesLabel: 'Cara menghiburkan dia',
    games: { call: 'Panggil dia', treat: 'Snek', ball: 'Bola benang', feather: 'Bulu mainan', laser: 'Titik merah', throne: 'Takhta', post: 'Mencakar' },
    featherHint: 'Gerakkan bulu itu. Dia sedang mempertimbangkannya.',
    laserHint: 'Seret titik merah di atas lantai. Itu dalam bidang kuasanya.',
    closeUp: 'Dari dekat',
    paws: 'Tapak kaki',
    sound: 'Dengkuran dan bunyi kecil',
    buzz: 'Rasa kehadirannya: getaran',
    freeCam: 'Kamera bebas',
    freeHintTouch: 'Kamera ini milik anda. Seret untuk berpusing, dua jari untuk bergerak dan zum, ketik dua kali untuk melihat lebih dekat.',
    freeHintKeys: 'Kamera ini milik anda. Seret untuk berpusing, seret dengan butang kanan untuk bergerak, tatal untuk zum, klik dua kali untuk melihat lebih dekat. Kekunci W A S D dan anak panah pun boleh.',
    inside: 'Lihat di dalam',
    insideLabel: 'Apa yang ada di bawah bulunya',
    layers: { muscles: 'Otot', deep: 'Otot dalam', bones: 'Tulang', organs: 'Organ', vessels: 'Salur darah', nerves: 'Saraf' },
    insideLoading: 'Mengambil rekod diraja…',
    insideHint: 'Ketik mana-mana bahagian untuk mengetahui namanya. Seret untuk memusingkannya.',
    insideFailed: 'Rekod tidak sampai. Semak sambungan dan cuba lagi.',
    systems: {
      bone: 'Tulang', muscle: 'Otot', organ: 'Organ', artery: 'Arteri', vein: 'Vena', nerve: 'Saraf',
      ligament: 'Ligamen atau rawan', pad: 'Tapak kaki',
    },
    says: {
      purr: ['Kebenaran diberikan. Teruskan.', 'Dia sedang mendengkur manja. Jangan terbiasa sangat.', 'Teknik yang boleh diterima.'],
      head: ['Dahi diraja. Silakan.', 'Ya. Di situ.'],
      back: ['Direkodkan. Teruskan.', 'Permohonan anda sedang disemak.'],
      hips: ['Tempat yang betul. Pekerja terbaik bulan ini.'],
      belly: ['Itu perangkap. Memang sentiasa perangkap.', 'Tiada siapa memberi amaran. Itu salah anda.'],
      paw: ['Kaki itu hak peribadi.', 'Tapak kaki bukan perkhidmatan awam.'],
      tail: ['Ekor itu hiasan. Jangan sentuh.', 'Dia perasan. Dia akan ingat.'],
      chin: ['Bawah dagu. Anda sudah terlatih.', 'Ya. Dagu. Semua jangan bergerak.'],
      enough: ['Cukup. Dia yang tentukan bila.', 'Sesi tamat. Ekor sudah bersuara.'],
      go: ['Memang dia nak ke situ pun.', 'Sedang berpindah. Ideanya sendiri, tentulah.'],
      coming: ['Dia datang. Kebetulan saja.', 'Panggilan diterima. Dia tiba ikut rentaknya sendiri.'],
      ignored: ['Dia dengar. Itu saja.', 'Panggilan anda penting baginya. Sila tunggu.'],
      here: ['Dia memang sudah di sini. Ada apa?', 'Anda panggil. Dia menguap.'],
      treat: ['Boleh diterima. Mana yang seterusnya?', 'Ufti diterima.'],
      bored: ['Bola benang boleh bersurai.', 'Dia sudah menang. Seterusnya.'],
      throne: ['Takhta diraja. Anda boleh tolong lap habuknya.', 'Tempat itu berpenghuni, walaupun kosong.'],
      post: ['Tiang cakar. Sofa sedang sibuk.', 'Menara tinjaunya. Laporan dibuat dari atas sana.'],
      box: ['Tadi ada barang di dalamnya. Kotaknya lebih bagus.', 'Hartanah utama. Satu bilik, bumbung terbuka.'],
      basket: ['Simpanan benang diraja.', 'Benang, menunggu perbicaraan.'],
      bowls: ['Mangkuk separuh kosong. Ini kecemasan.', 'Makan malam lambat. Memang selalu lambat.'],
      throned: ['Dia sudah bersemayam. Mahkamah bersidang.', 'Dia sudah duduk. Anda boleh terus berdiri.'],
      scratched: ['Tiang sudah diperiksa. Tidak lama lagi perlu diganti.', 'Manikur selesai. Kakitangan boleh menyapu sekarang.'],
    },
  },
  zh: {
    metaTitle: '觐见女王陛下 · Picha 🐾',
    metaDescription: '以 3D 形式觐见 Picha：摸摸她，扔扔毛线球，献上零食，再礼貌地请她坐下、伸个懒腰或打个盹。',
    kicker: '仅限预约',
    title: '觐见女王陛下',
    appTitle: '女王陛下',
    blurb: '一场三维的私人觐见。她按自己的真实尺寸打造，行事全凭心情。你可以提出请求。',
    sceneLabel: '3D 的 Picha，在她游戏室的地毯上',
    hint: '摸摸她，弹一下毛线球，或点一下地毯让她走过去。',
    welcomeBack: '哦，又是你。她假装不记得了。',
    loading: '女王陛下正在更衣',
    loadingNote: '每一根毛都由猫爪亲自摆放。',
    failed: {
      noGraphics: '这个浏览器目前无法显示 3D，她在此不接见访客。请换一个浏览器或设备。',
      other: '觐见被迫中断。请检查网络后再次求见。',
      retry: '再次求见',
    },
    requestsLabel: '她或许会考虑的请求',
    acts: {
      sit: '坐下', walk: '走走', play: '扑击', lie: '趴下', loaf: '农民揣', groom: '洗脸',
      yawn: '打哈欠', stretch: '伸懒腰', knead: '踩奶', sleep: '打盹', stand: '站起来',
    },
    gamesLabel: '逗她开心的办法',
    games: { call: '叫她', treat: '零食', ball: '毛线球', feather: '羽毛', laser: '红点', throne: '御座', post: '磨爪子' },
    featherHint: '动一动羽毛。她正在考虑。',
    laserHint: '在地板上拖动红点。那归她管辖。',
    closeUp: '近看',
    paws: '肉垫',
    sound: '呼噜声和小动静',
    buzz: '感受她：振动',
    freeCam: '自由镜头',
    freeHintTouch: '镜头交给您了。拖动旋转，双指移动和缩放，双击凑近看。',
    freeHintKeys: '镜头交给您了。拖动旋转，按住右键拖动可平移，滚轮缩放，双击凑近看。W A S D 和方向键也可以用。',
    inside: '看看里面',
    insideLabel: '毛皮之下',
    layers: { muscles: '肌肉', deep: '深层肌肉', bones: '骨骼', organs: '器官', vessels: '血管', nerves: '神经' },
    insideLoading: '正在调取皇家档案…',
    insideHint: '点按任意部位查看名称，拖动可以转动她。',
    insideFailed: '档案没有送达。请检查网络后重试。',
    systems: {
      bone: '骨骼', muscle: '肌肉', organ: '器官', artery: '动脉', vein: '静脉', nerve: '神经',
      ligament: '韧带或软骨', pad: '肉垫',
    },
    says: {
      purr: ['准了。继续。', '她在打呼噜。别习以为常。', '手法尚可。'],
      head: ['这是御额。请继续。', '对，就是那里。'],
      back: ['已记录。继续。', '你的申请正在审核中。'],
      hips: ['位置正确。本月最佳员工。'],
      belly: ['这是陷阱。一直都是陷阱。', '没人警告过你。那是你的问题。'],
      paw: ['那只爪子是私人的。', '爪子不提供公共服务。'],
      tail: ['尾巴是装饰品。请勿触摸。', '她注意到了。她会记住的。'],
      chin: ['下巴底下。你训练得不错。', '对，下巴。谁都别动。'],
      enough: ['够了。够不够由她说了算。', '本次服务结束。尾巴已经发话。'],
      go: ['她本来就要去那里。', '正在移驾。当然是她自己的主意。'],
      coming: ['她来了。纯属巧合。', '传唤已收到。她按自己的节奏到场。'],
      ignored: ['她听见了。仅此而已。', '您的来电对她很重要，请稍候。'],
      here: ['她已经在这儿了。什么事？', '你叫了她。她打了个哈欠。'],
      treat: ['尚可。下一个呢？', '贡品已收。'],
      bored: ['毛线球可以退下了。', '她已经赢了。下一项。'],
      throne: ['御座。你可以帮忙掸掸灰。', '那个位子有人，空着也算。'],
      post: ['猫抓柱。沙发当时没空。', '她的瞭望台。报告都从上面发出。'],
      box: ['里面原本装着东西。还是箱子好。', '黄金地段。一居室，露天屋顶。'],
      basket: ['皇家毛线储备。', '毛线，等候审判。'],
      bowls: ['碗空了一半。这是紧急情况。', '晚饭晚了。永远都晚。'],
      throned: ['她已就座。现在开庭。', '她坐下了。你可以继续站着。'],
      scratched: ['柱子检查完毕。很快就该换新的了。', '指甲修好了。工作人员可以来扫地了。'],
    },
  },
  fa: {
    metaTitle: 'دیدار با علیاحضرت · Picha 🐾',
    metaDescription:
      'شرفیابی سه‌بعدی به حضور Picha: نوازشش کنید، کلاف را پرت کنید، تشویقی بیاورید و مؤدبانه بخواهید بنشیند، کش بیاید یا چرتی بزند.',
    kicker: 'فقط با وقت قبلی',
    title: 'دیدار با علیاحضرت',
    appTitle: 'علیاحضرت',
    blurb:
      'یک شرفیابی خصوصی، در سه بُعد. با اندازه‌های واقعی خودش ساخته شده و هر کاری دلش بخواهد می‌کند. شما می‌توانید درخواست بدهید.',
    sceneLabel: 'پیچا به صورت سه‌بعدی، روی فرش اتاق بازی‌اش',
    hint: 'نوازشش کنید، کلاف را پرت کنید، یا روی فرش بزنید تا به آنجا برود.',
    welcomeBack: 'باز هم شما. وانمود می‌کند یادش نیست.',
    loading: 'علیاحضرت در حال آماده شدن است',
    loadingNote: 'هر تار مو با پنجه سر جایش گذاشته می‌شود.',
    failed: {
      noGraphics: 'این مرورگر فعلاً نمی‌تواند سه‌بعدی نمایش دهد، پس او اینجا مهمان نمی‌پذیرد. مرورگر یا دستگاه دیگری را امتحان کنید.',
      other: 'شرفیابی نیمه‌کاره ماند. اتصال اینترنت را بررسی کنید و دوباره درخواست بدهید.',
      retry: 'درخواست دوباره',
    },
    requestsLabel: 'درخواست‌هایی که شاید بررسی کند',
    acts: {
      sit: 'بنشین', walk: 'قدم بزن', play: 'بپر', lie: 'دراز بکش', loaf: 'نان شو', groom: 'خودت را بشور',
      yawn: 'خمیازه بکش', stretch: 'کش بیا', knead: 'خمیر ورز بده', sleep: 'چرت بزن', stand: 'بایست',
    },
    gamesLabel: 'راه‌های سرگرم کردن او',
    games: { call: 'صدایش کن', treat: 'تشویقی', ball: 'کلاف', feather: 'پر', laser: 'نقطه‌ی قرمز', throne: 'تخت سلطنت', post: 'چنگ زدن' },
    featherHint: 'پر را حرکت دهید. دارد بررسی‌اش می‌کند.',
    laserHint: 'نقطه‌ی قرمز را روی زمین بکشید. آنجا حوزه‌ی اختیارات اوست.',
    closeUp: 'از نزدیک',
    paws: 'کف پنجه‌ها',
    sound: 'خُرخُر و صداهای کوچک',
    buzz: 'حسش کنید: لرزش',
    freeCam: 'دوربین آزاد',
    freeHintTouch: 'دوربین در اختیار شماست. بکشید تا بچرخد، با دو انگشت جابه‌جا و بزرگ‌نمایی کنید، و دو بار ضربه بزنید تا نزدیک‌تر ببینید.',
    freeHintKeys: 'دوربین در اختیار شماست. بکشید تا بچرخد، با دکمه‌ی راست بکشید تا جابه‌جا شود، با چرخ ماوس بزرگ‌نمایی کنید و دوبار کلیک کنید تا نزدیک‌تر ببینید. کلیدهای W A S D و جهت‌نما هم کار می‌کنند.',
    inside: 'نگاهی به درون',
    insideLabel: 'زیر پوشش مو',
    layers: { muscles: 'عضلات', deep: 'عضلات عمقی', bones: 'استخوان‌ها', organs: 'اندام‌ها', vessels: 'رگ‌ها', nerves: 'اعصاب' },
    insideLoading: 'در حال آوردن پرونده‌های سلطنتی…',
    insideHint: 'برای دیدن نام هر بخش روی آن بزنید. برای چرخاندن، بکشید.',
    insideFailed: 'پرونده‌ها نرسید. اتصال اینترنت را بررسی کنید و دوباره امتحان کنید.',
    systems: {
      bone: 'استخوان', muscle: 'عضله', organ: 'اندام', artery: 'سرخرگ', vein: 'سیاهرگ', nerve: 'عصب',
      ligament: 'رباط یا غضروف', pad: 'بالشتک پنجه',
    },
    says: {
      purr: ['اجازه داده شد. ادامه دهید.', 'دارد خُرخُر می‌کند. عادت نکنید.', 'روش قابل قبولی است.'],
      head: ['پیشانی سلطنتی. بفرمایید.', 'بله. همان‌جا.'],
      back: ['ثبت شد. ادامه دهید.', 'درخواست شما در دست بررسی است.'],
      hips: ['جای درست. کارمند نمونه‌ی ماه.'],
      belly: ['تله بود. همیشه تله است.', 'کسی به شما هشدار نداد. تقصیر خودتان است.'],
      paw: ['آن پنجه خصوصی است.', 'پنجه‌ها خدمات عمومی نیستند.'],
      tail: ['دُم تزئینی است. دست نزنید.', 'متوجه شد. یادش می‌ماند.'],
      chin: ['زیر چانه. خوب تربیت شده‌اید.', 'بله، چانه. کسی تکان نخورد.'],
      enough: ['کافی است. زمانش را او تعیین می‌کند.', 'جلسه تمام شد. دُم حرفش را زد.'],
      go: ['خودش داشت می‌رفت آنجا.', 'در حال جابه‌جایی. البته فکر خودش بود.'],
      coming: ['دارد می‌آید. کاملاً اتفاقی.', 'احضاریه رسید. با سرعت دلخواه خودش می‌آید.'],
      ignored: ['شنید. همین.', 'تماس شما برای او مهم است. لطفاً منتظر بمانید.'],
      here: ['همین‌جاست. امرتان؟', 'صدایش کردید. خمیازه کشید.'],
      treat: ['قابل قبول است. بعدی کجاست؟', 'پیشکش دریافت شد.'],
      bored: ['کلاف مرخص است.', 'شکستش داد. مورد بعدی.'],
      throne: ['تخت سلطنت. می‌توانید گردگیری‌اش کنید.', 'آن صندلی صاحب دارد، حتی وقتی خالی است.'],
      post: ['ستون چنگ زدن. مبل وقت نداشت.', 'برج دیده‌بانی او. گزارش‌ها از آن بالا می‌رسد.'],
      box: ['اولش چیزی داخلش بود. خود جعبه بهتر است.', 'ملک مرغوب. یک‌خوابه، با سقف باز.'],
      basket: ['ذخیره‌ی سلطنتی کاموا.', 'کاموا، در انتظار محاکمه.'],
      bowls: ['کاسه نیمه‌خالی است. وضعیت اضطراری است.', 'شام دیر شده. همیشه دیر می‌شود.'],
      throned: ['جلوس فرمودند. دادگاه رسمی است.', 'ایشان نشستند. شما می‌توانید ایستاده بمانید.'],
      scratched: ['ستون بازرسی شد. به‌زودی باید عوض شود.', 'مانیکور تمام شد. کارکنان می‌توانند جارو بزنند.'],
    },
  },
};

export const getMajestyCopy = (locale?: string): MajestyCopy =>
  majestyCopy[locale ?? 'en'] ?? majestyCopy.en;
