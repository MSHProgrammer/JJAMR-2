export type AdminPowerCategory =
  | 'rooms'
  | 'pranks'
  | 'names'
  | 'scores'
  | 'moderation'
  | 'games_secret'
  | 'messages'
  | 'accounts'
  | 'system'
  | 'data';

export interface AdminSuperPower {
  id: string;
  label: string;
  category: AdminPowerCategory;
  action: string;
  value?: number;
  text?: string;
  gameId?: string;
  needsRoom?: boolean;
  needsTarget?: boolean;
  danger?: boolean;
  clientToggle?: 'plus' | 'galaxy' | 'edu' | 'live' | 'jamrain_reset' | 'alhamdan_toggle';
}

export const ADMIN_POWER_CATEGORIES: Array<{ id: AdminPowerCategory | 'all'; label: string }> = [
  { id: 'all', label: 'الكل (130)' },
  { id: 'rooms', label: 'الغرف (15)' },
  { id: 'pranks', label: 'المقالب الحية (20)' },
  { id: 'names', label: 'تخريب الأسماء (15)' },
  { id: 'scores', label: 'التلاعب بالنقاط (16)' },
  { id: 'moderation', label: 'الطرد والإشراف (14)' },
  { id: 'games_secret', label: 'كشف الألعاب (14)' },
  { id: 'messages', label: 'الرسائل والإعلان (10)' },
  { id: 'accounts', label: 'الحسابات (8)' },
  { id: 'system', label: 'النظام والأوضاع (10)' },
  { id: 'data', label: 'البيانات والبلاغات (8)' },
];

export const ADMIN_SUPER_POWERS: AdminSuperPower[] = [
  // 1. Rooms (15)
  { id: 'r1', label: 'قفل الغرفة (منع الدخول)', category: 'rooms', action: 'room_lock', needsRoom: true },
  { id: 'r2', label: 'فتح الغرفة للانضمام', category: 'rooms', action: 'room_unlock', needsRoom: true },
  { id: 'r3', label: 'تجميد الغرفة بالكامل', category: 'rooms', action: 'room_freeze', needsRoom: true },
  { id: 'r4', label: 'فك تجميد الغرفة', category: 'rooms', action: 'room_unfreeze', needsRoom: true },
  { id: 'r5', label: 'بدء المباراة إجبارياً', category: 'rooms', action: 'room_force_start', needsRoom: true },
  { id: 'r6', label: 'إرجاع الغرفة للردهة', category: 'rooms', action: 'room_force_lobby', needsRoom: true },
  { id: 'r7', label: 'تدمير وإغلاق الغرفة', category: 'rooms', action: 'room_destroy', needsRoom: true, danger: true },
  { id: 'r8', label: 'تبديل إلى: برا السالفة', category: 'rooms', action: 'room_switch_game', gameId: 'barrah_salfa', needsRoom: true },
  { id: 'r9', label: 'تبديل إلى: مافيا بدون حكم', category: 'rooms', action: 'room_switch_game', gameId: 'mafia_no_hakam', needsRoom: true },
  { id: 'r10', label: 'تبديل إلى: تلفزيون خربان', category: 'rooms', action: 'room_switch_game', gameId: 'broken_tv', needsRoom: true },
  { id: 'r11', label: 'تبديل إلى: اسم حيوان نبات', category: 'rooms', action: 'room_switch_game', gameId: 'ism_hayawan', needsRoom: true },
  { id: 'r12', label: 'تبديل إلى: المحقق الشاطر', category: 'rooms', action: 'room_switch_game', gameId: 'smart_detective', needsRoom: true },
  { id: 'r13', label: 'تبديل إلى: جمرين', category: 'rooms', action: 'room_switch_game', gameId: 'jamrain', needsRoom: true },
  { id: 'r14', label: 'تفعيل الوضع البطيء للشات', category: 'rooms', action: 'room_slow_mode', needsRoom: true },
  { id: 'r15', label: 'تنظيف الغرف الفارغة', category: 'rooms', action: 'rooms_flush_empty' },

  // 2. Live Visual / Sound Pranks (20)
  { id: 'p1', label: 'هزّ الشاشة (زلزال)', category: 'pranks', action: 'shake', needsRoom: true },
  { id: 'p2', label: 'قلب الشاشة رأساً على عقب', category: 'pranks', action: 'flip', needsRoom: true },
  { id: 'p3', label: 'عكس جميع الألوان', category: 'pranks', action: 'invert', needsRoom: true },
  { id: 'p4', label: 'تشويش وتضبيب الشاشة', category: 'pranks', action: 'blur', needsRoom: true },
  { id: 'p5', label: 'تأثير غليتش عنيف', category: 'pranks', action: 'glitch', needsRoom: true },
  { id: 'p6', label: 'ألوان قوس قزح ديسكو', category: 'pranks', action: 'rainbow', needsRoom: true },
  { id: 'p7', label: 'إطفاء الشاشة (سواد 5ث)', category: 'pranks', action: 'blackout', needsRoom: true, danger: true },
  { id: 'p8', label: 'تحذير ضخم أعلى الشاشة', category: 'pranks', action: 'warning_popup', text: 'انتبهوا... الأدمن يراقبكم الآن!', needsRoom: true },
  { id: 'p9', label: 'مقلب «انقطع الاتصال!»', category: 'pranks', action: 'fake_disconnect', needsRoom: true },
  { id: 'p10', label: 'قنبلة احتفال وكونفيتي', category: 'pranks', action: 'confetti_bomb', needsRoom: true },
  { id: 'p11', label: 'مقلب «خسرت المباراة!»', category: 'pranks', action: 'fake_lose', needsRoom: true },
  { id: 'p12', label: 'مطر الماتريكس الأخضر', category: 'pranks', action: 'matrix_rain', needsRoom: true },
  { id: 'p13', label: 'تصغير خط الشاشة جداً', category: 'pranks', action: 'tiny_font', needsRoom: true },
  { id: 'p14', label: 'تكبير خط الشاشة بجنون', category: 'pranks', action: 'huge_font', needsRoom: true },
  { id: 'p15', label: 'إمالة الشاشة 12°', category: 'pranks', action: 'spin_360', needsRoom: true },
  { id: 'p16', label: 'فلاش أحمر/أبيض متقطع', category: 'pranks', action: 'strobe', needsRoom: true },
  { id: 'p17', label: 'إنذار صوتي مفاجئ', category: 'pranks', action: 'siren', needsRoom: true },
  { id: 'p18', label: 'صوت ضغطة/نغمة مزعجة', category: 'pranks', action: 'laugh_sfx', needsRoom: true },
  { id: 'p19', label: 'شاشة تحميل وهمية 99%', category: 'pranks', action: 'fake_loading', needsRoom: true },
  { id: 'p20', label: 'إزالة كل المقالب فوراً', category: 'pranks', action: 'clear_effects', needsRoom: true },

  // 3. Name & Identity Trolling (15)
  { id: 'n1', label: 'تخريب جميع الأسماء (أكل)', category: 'names', action: 'names_troll_all', needsRoom: true },
  { id: 'n2', label: 'بعثرة حروف كل الأسماء', category: 'names', action: 'names_scramble_all', needsRoom: true },
  { id: 'n3', label: 'عكس كل الأسماء', category: 'names', action: 'names_reverse_all', needsRoom: true },
  { id: 'n4', label: 'تقطيع الأسماء برموز ▓░', category: 'names', action: 'names_glitch_all', needsRoom: true },
  { id: 'n5', label: 'إضافة [مراقَب] للجميع', category: 'names', action: 'names_prefix_watched', needsRoom: true },
  { id: 'n6', label: 'إضافة تاج 👑 للجميع', category: 'names', action: 'names_suffix_crown', needsRoom: true },
  { id: 'n7', label: 'إخفاء كل الأسماء إلى ???', category: 'names', action: 'names_wipe_unknown', needsRoom: true },
  { id: 'n8', label: 'ترقيم اللاعبين مشتبه #1', category: 'names', action: 'names_number_all', needsRoom: true },
  { id: 'n9', label: 'تحويل الكل إلى «الأدمن الحقيقي»', category: 'names', action: 'names_all_admin', needsRoom: true },
  { id: 'n10', label: 'قنبلة إيموجي بالأسماء', category: 'names', action: 'names_emoji_bomb', needsRoom: true },
  { id: 'n11', label: 'تبديل الأسماء عشوائياً بينهم', category: 'names', action: 'names_swap_random', needsRoom: true },
  { id: 'n12', label: 'تخريب اسم اللاعب المحدد', category: 'names', action: 'player_corrupt_name', needsRoom: true, needsTarget: true },
  { id: 'n13', label: 'تبديل صور الجميع عشوائياً', category: 'names', action: 'avatars_randomize', needsRoom: true },
  { id: 'n14', label: 'توحيد صورة الجميع', category: 'names', action: 'avatars_unify', needsRoom: true },
  { id: 'n15', label: 'استعادة الأسماء الأصلية', category: 'names', action: 'names_restore_all', needsRoom: true },

  // 4. Score Manipulation (16)
  { id: 's1', label: '+10 نقاط للجميع', category: 'scores', action: 'scores_add_all', value: 10, needsRoom: true },
  { id: 's2', label: '+50 نقطة للجميع', category: 'scores', action: 'scores_add_all', value: 50, needsRoom: true },
  { id: 's3', label: '+100 نقطة للجميع', category: 'scores', action: 'scores_add_all', value: 100, needsRoom: true },
  { id: 's4', label: '+500 نقطة للجميع', category: 'scores', action: 'scores_add_all', value: 500, needsRoom: true },
  { id: 's5', label: '+9999 نقطة للجميع', category: 'scores', action: 'scores_add_all', value: 9999, needsRoom: true },
  { id: 's6', label: '-100 نقطة للجميع', category: 'scores', action: 'scores_add_all', value: -100, needsRoom: true },
  { id: 's7', label: '-500 نقطة للجميع', category: 'scores', action: 'scores_add_all', value: -500, needsRoom: true },
  { id: 's8', label: 'تدبيل نقاط الجميع ×2', category: 'scores', action: 'scores_double_all', needsRoom: true },
  { id: 's9', label: 'خصم نصف نقاط الجميع', category: 'scores', action: 'scores_halve_all', needsRoom: true },
  { id: 's10', label: 'تصفير نقاط الجميع', category: 'scores', action: 'scores_zero_all', needsRoom: true, danger: true },
  { id: 's11', label: 'عكس النقاط (سالب/موجب)', category: 'scores', action: 'scores_reverse_all', needsRoom: true },
  { id: 's12', label: 'تبديل نقاط المتصدر والأخير', category: 'scores', action: 'scores_swap_leader_last', needsRoom: true },
  { id: 's13', label: 'بعثرة النقاط عشوائياً', category: 'scores', action: 'scores_randomize', needsRoom: true },
  { id: 's14', label: 'تتويج لاعب عشوائي +500', category: 'scores', action: 'scores_crown_random', needsRoom: true },
  { id: 's15', label: 'رفع الأخير للصدارة', category: 'scores', action: 'scores_boost_last', needsRoom: true },
  { id: 's16', label: 'حفظ لقطة النقاط الآن', category: 'scores', action: 'scores_snapshot_save', needsRoom: true },

  // 5. Moderation & Kicks (14)
  { id: 'm1', label: 'طرد اللاعب المحدد', category: 'moderation', action: 'player_kick', needsRoom: true, needsTarget: true, danger: true },
  { id: 'm2', label: 'حظر اللاعب المحدد', category: 'moderation', action: 'player_ban', needsRoom: true, needsTarget: true, danger: true },
  { id: 'm3', label: 'طرد المتصدر فوراً', category: 'moderation', action: 'kick_leader', needsRoom: true, danger: true },
  { id: 'm4', label: 'طرد الأخير فوراً', category: 'moderation', action: 'kick_last', needsRoom: true },
  { id: 'm5', label: 'طرد لاعب عشوائي', category: 'moderation', action: 'kick_random', needsRoom: true },
  { id: 'm6', label: 'طرد كل الضيوف (إبقاء المضيف)', category: 'moderation', action: 'kick_non_hosts', needsRoom: true, danger: true },
  { id: 'm7', label: 'طرد جميع اللاعبين وإغلاق الغرفة', category: 'moderation', action: 'kick_all', needsRoom: true, danger: true },
  { id: 'm8', label: 'نقل القيادة للاعب المحدد', category: 'moderation', action: 'transfer_host', needsRoom: true, needsTarget: true },
  { id: 'm9', label: 'نقل القيادة عشوائياً', category: 'moderation', action: 'transfer_host_random', needsRoom: true },
  { id: 'm10', label: 'كتم شات اللاعب المحدد', category: 'moderation', action: 'player_mute', needsRoom: true, needsTarget: true },
  { id: 'm11', label: 'فك كتم اللاعب المحدد', category: 'moderation', action: 'player_unmute', needsRoom: true, needsTarget: true },
  { id: 'm12', label: 'كتم شات الغرفة بالكامل', category: 'moderation', action: 'mute_all', needsRoom: true },
  { id: 'm13', label: 'فك كتم شات الغرفة', category: 'moderation', action: 'unmute_all', needsRoom: true },
  { id: 'm14', label: 'إلغاء الحظر عن الجميع', category: 'moderation', action: 'unban_all' },

  // 6. Game Sabotage & Secret Reveal (14)
  { id: 'g1', label: 'فضح السر في شات الغرفة!', category: 'games_secret', action: 'game_reveal_secret_chat', needsRoom: true, danger: true },
  { id: 'g2', label: 'تبديل اللي برا السالفة سراً', category: 'games_secret', action: 'barrah_swap_spy', needsRoom: true },
  { id: 'g3', label: 'إجبار التصويت (برا السالفة)', category: 'games_secret', action: 'barrah_force_vote', needsRoom: true },
  { id: 'g4', label: 'إنهاء جولة برا السالفة', category: 'games_secret', action: 'barrah_skip_round', needsRoom: true },
  { id: 'g5', label: 'فضح كل أدوار المافيا بالشات', category: 'games_secret', action: 'mafia_reveal_roles_chat', needsRoom: true, danger: true },
  { id: 'g6', label: 'إنزال الليل فوراً (مافيا)', category: 'games_secret', action: 'mafia_force_night', needsRoom: true },
  { id: 'g7', label: 'إشراق النهار والتصويت (مافيا)', category: 'games_secret', action: 'mafia_force_day', needsRoom: true },
  { id: 'g8', label: 'تغيير الحرف فجأة (اسم حيوان)', category: 'games_secret', action: 'ism_reroll_letter', needsRoom: true },
  { id: 'g9', label: 'إيقاف الجولة إجبارياً (اسم حيوان)', category: 'games_secret', action: 'ism_force_stop', needsRoom: true },
  { id: 'g10', label: 'القفز للكشف (تلفزيون خربان)', category: 'games_secret', action: 'broken_tv_skip', needsRoom: true },
  { id: 'g11', label: 'مسح كل الرسمات (تلفزيون خربان)', category: 'games_secret', action: 'broken_tv_clear_draw', needsRoom: true },
  { id: 'g12', label: 'إخفاء أدلة المحقق الشاطر', category: 'games_secret', action: 'detective_clear_clues', needsRoom: true },
  { id: 'g13', label: 'كشف القاتل (المحقق الشاطر)', category: 'games_secret', action: 'detective_reveal_killer', needsRoom: true },
  { id: 'g14', label: 'تدبيل نقاط جمرين / تخطي دور', category: 'games_secret', action: 'jamrain_double_points', needsRoom: true },

  // 7. Messages & Announcements (10)
  { id: 'msg1', label: 'إعلان: «دخل الأدمن الغرفة!»', category: 'messages', action: 'room_announce_enter', needsRoom: true },
  { id: 'msg2', label: 'تعميم لجميع الغرف النشطة', category: 'messages', action: 'rooms_announce_all', text: 'رسالة عاجلة من الأدمن لجميع الغرف!' },
  { id: 'msg3', label: 'تثبيت شريط علوي للغرفة', category: 'messages', action: 'room_pin_banner', text: 'هذه الغرفة تحت مراقبة الأدمن المباشرة', needsRoom: true },
  { id: 'msg4', label: 'إزالة الشريط المثبت', category: 'messages', action: 'room_clear_banner', needsRoom: true },
  { id: 'msg5', label: 'عد تنازلي ومفاجأة (3-2-1)', category: 'messages', action: 'room_countdown', needsRoom: true },
  { id: 'msg6', label: 'إرسال 5 رسائل إنذار متتالية', category: 'messages', action: 'room_spam_system', needsRoom: true },
  { id: 'msg7', label: 'مسح سجل الدردشة بالكامل', category: 'messages', action: 'room_wipe_chat', needsRoom: true },
  { id: 'msg8', label: 'رسالة نظام: «الكل صامت!»', category: 'messages', action: 'room_say_as_system', text: 'انتباه من الإدارة: التزموا الهدوء!', needsRoom: true },
  { id: 'msg9', label: 'إرسال رسالة باسم اللاعب المحدد', category: 'messages', action: 'room_say_as_player', text: 'أنا أعترف إني برا السالفة 😅', needsRoom: true, needsTarget: true },
  { id: 'msg10', label: 'رسالة: «تم رصد مخالفة»', category: 'messages', action: 'warning_popup', text: 'تم رصد حركة مريبة داخل الغرفة!', needsRoom: true },

  // 8. Accounts Management (8)
  { id: 'a1', label: 'إلغاء حظر جميع الحسابات', category: 'accounts', action: 'accounts_clear_all_bans' },
  { id: 'a2', label: 'حذف الحسابات الخاملة (30 يوم)', category: 'accounts', action: 'accounts_delete_inactive', danger: true },
  { id: 'a3', label: 'إجبار تصفية الغرف المنقطعة', category: 'accounts', action: 'rooms_flush_empty' },
  { id: 'a4', label: 'استعادة النقاط المحفوظة', category: 'accounts', action: 'scores_snapshot_restore', needsRoom: true },
  { id: 'a5', label: 'تساوي نقاط الجميع (تعادل)', category: 'accounts', action: 'scores_force_tie', needsRoom: true },
  { id: 'a6', label: 'خصم 50% من المتصدر', category: 'accounts', action: 'scores_drain_leader', needsRoom: true },
  { id: 'a7', label: 'تجميد لاعب محدد', category: 'accounts', action: 'player_freeze', needsRoom: true, needsTarget: true },
  { id: 'a8', label: 'فك تجميد لاعب محدد', category: 'accounts', action: 'player_unfreeze', needsRoom: true, needsTarget: true },

  // 9. System & Modes (10)
  { id: 'sy1', label: 'تشغيل/إيقاف الصيانة الشاملة', category: 'system', action: 'system_maintenance_toggle', danger: true },
  { id: 'sy2', label: 'وضع كل الألعاب تحت الصيانة', category: 'system', action: 'games_maintenance_all', danger: true },
  { id: 'sy3', label: 'تفعيل كل الألعاب للجميع', category: 'system', action: 'games_activate_all' },
  { id: 'sy4', label: 'تبديل مزايا بلس (pls1)', category: 'system', action: 'client', clientToggle: 'plus' },
  { id: 'sy5', label: 'تبديل وضع المجرة (Galaxy)', category: 'system', action: 'client', clientToggle: 'galaxy' },
  { id: 'sy6', label: 'تبديل الوضع التعليمي (edu)', category: 'system', action: 'client', clientToggle: 'edu' },
  { id: 'sy7', label: 'تبديل جمر لايف (live)', category: 'system', action: 'client', clientToggle: 'live' },
  { id: 'sy8', label: 'تصفير سجل أسئلة جمرين', category: 'system', action: 'client', clientToggle: 'jamrain_reset' },
  { id: 'sy9', label: 'تبديل كود alhamdan', category: 'system', action: 'client', clientToggle: 'alhamdan_toggle' },
  { id: 'sy10', label: 'تدمير وإغلاق كل الغرف فوراً', category: 'system', action: 'rooms_destroy_all', danger: true },

  // 10. Data, Reports & Cheats (8)
  { id: 'd1', label: 'إغلاق جميع البلاغات دفعة واحدة', category: 'data', action: 'reports_resolve_all' },
  { id: 'd2', label: 'حذف البلاغات المغلقة فقط', category: 'data', action: 'reports_delete_resolved' },
  { id: 'd3', label: 'مسح جميع البلاغات نهائياً', category: 'data', action: 'reports_wipe_all', danger: true },
  { id: 'd4', label: 'إنشاء كود سري عشوائي', category: 'data', action: 'cheats_create_random' },
  { id: 'd5', label: 'تعطيل كل الأكواد المخصصة', category: 'data', action: 'cheats_disable_all', danger: true },
  { id: 'd6', label: 'مسح سجل أحداث الأدمن', category: 'data', action: 'audit_clear' },
  { id: 'd7', label: 'تصفير نقاط اللاعب المحدد', category: 'data', action: 'player_score_set', value: 0, needsRoom: true, needsTarget: true },
  { id: 'd8', label: 'منح +1000 للاعب المحدد', category: 'data', action: 'player_score_add', value: 1000, needsRoom: true, needsTarget: true },
];
