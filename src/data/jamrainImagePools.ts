// Verified local image pools & contextual resolver for Jamrain questions.
// Every path here has been verified to exist under /public/assets/jamrain/.

const V = '/assets/jamrain/q/visual';
const Y = '/assets/jamrain/q/yt';
const F = '/assets/jamrain/q/flags';
const A = '/assets/jamrain/q/almajd';

export const TOPIC_EXTRA_IMAGES: Record<string, string[]> = {
  // RELIGION
  top_quran: [`${V}/kaaba.jpg`, `${V}/haram.jpg`, `${V}/nabawi.jpg`, `${V}/aqsa.jpg`, `${V}/dome_rock.jpg`],
  top_seerah: [`${V}/kaaba.jpg`, `${V}/nabawi.jpg`, `${V}/haram.jpg`, `${V}/aqsa.jpg`, `${V}/dome_rock.jpg`],
  top_sahaba: [`${V}/nabawi.jpg`, `${V}/kaaba.jpg`, `${V}/haram.jpg`, `${V}/aqsa.jpg`, `${V}/cordoba.jpg`],
  top_prophets: [`${V}/kaaba.jpg`, `${V}/aqsa.jpg`, `${V}/dome_rock.jpg`, `${V}/petra.jpg`, `${V}/nile.jpg`],
  top_ramadan: [`${V}/haram.jpg`, `${V}/nabawi.jpg`, `${V}/zayed_mosque.jpg`, `${V}/qaboos_mosque.jpg`, `${V}/arabic_coffee.jpg`],
  top_hajj: [`${V}/kaaba.jpg`, `${V}/haram.jpg`, `${V}/nabawi.jpg`, `${V}/arabic_coffee.jpg`],
  top_women_islam: [`${V}/nabawi.jpg`, `${V}/haram.jpg`, `${V}/kaaba.jpg`, `${V}/zayed_mosque.jpg`],
  top_ghazawat: [`${V}/nabawi.jpg`, `${V}/kaaba.jpg`, `${V}/haram.jpg`, `${V}/camel.jpg`],
  top_hijri: [`${V}/moon.jpg`, `${V}/kaaba.jpg`, `${V}/nabawi.jpg`, `${V}/haram.jpg`, `${V}/qaboos_mosque.jpg`],
  top_mosques: [`${V}/kaaba.jpg`, `${V}/nabawi.jpg`, `${V}/aqsa.jpg`, `${V}/dome_rock.jpg`, `${V}/zayed_mosque.jpg`, `${V}/qaboos_mosque.jpg`, `${V}/hagia_sophia.jpg`, `${V}/cordoba.jpg`],
  top_ethics: [`${V}/haram.jpg`, `${V}/nabawi.jpg`, `${V}/zayed_mosque.jpg`, `${V}/qaboos_mosque.jpg`, `${V}/arabic_coffee.jpg`],
  top_fiqh_basics: [`${V}/kaaba.jpg`, `${V}/haram.jpg`, `${V}/nabawi.jpg`, `${V}/zayed_mosque.jpg`],

  // CULTURE
  top_flags: [`${F}/sa.png`, `${F}/eg.png`, `${F}/ae.png`, `${F}/jp.png`, `${F}/fr.png`, `${F}/br.png`],
  top_world_capitals: [`${V}/paris.jpg`, `${V}/london.jpg`, `${V}/tokyo.jpg`, `${V}/cairo.jpg`, `${V}/riyadh.jpg`, `${V}/istanbul.jpg`],
  top_currencies: [`${V}/riyadh.jpg`, `${V}/dubai.jpg`, `${V}/london.jpg`, `${V}/tokyo.jpg`, `${V}/paris.jpg`],
  top_arab_geo: [`${V}/riyadh.jpg`, `${V}/jeddah.jpg`, `${V}/dubai.jpg`, `${V}/cairo.jpg`, `${V}/nile.jpg`, `${V}/petra.jpg`, `${V}/hegra.jpg`, `${V}/jordan.jpg`],
  top_saudi_regions: [`${V}/riyadh.jpg`, `${V}/jeddah.jpg`, `${V}/diriyah.jpg`, `${V}/hegra.jpg`, `${V}/kingdom_centre.jpg`, `${V}/kaaba.jpg`, `${V}/nabawi.jpg`, `${V}/camel.jpg`],
  top_saudi_vision: ['/assets/jamrain/top_saudi_vision.png', `${V}/riyadh.jpg`, `${V}/diriyah.jpg`, `${V}/hegra.jpg`, `${V}/kingdom_centre.jpg`, `${V}/jeddah.jpg`],
  top_world_landmarks: [`${V}/eiffel.jpg`, `${V}/colosseum.jpg`, `${V}/taj_mahal.jpg`, `${V}/great_wall.jpg`, `${V}/petra.jpg`, `${V}/giza.jpg`, `${V}/big_ben.jpg`, `${V}/machu_picchu.jpg`, `${V}/sydney_opera.jpg`, `${V}/pisa.jpg`],
  top_architecture: [`${V}/burj_khalifa.jpg`, `${V}/museum_future.jpg`, `${V}/sagrada_familia.jpg`, `${V}/alhambra.jpg`, `${V}/hagia_sophia.jpg`, `${V}/tower_bridge.jpg`, `${V}/kingdom_centre.jpg`, `${V}/golden_gate.jpg`],
  top_animals_wild: [`${V}/cheetah.jpg`, `${V}/falcon.jpg`, `${V}/oryx.jpg`, `${V}/camel.jpg`, `${V}/panda.jpg`, `${V}/elephant.jpg`, `${V}/giraffe.jpg`, `${V}/penguin.jpg`, `${V}/blue_whale.jpg`, `${V}/white_shark.jpg`, `${V}/koala.jpg`, `${V}/snow_leopard.jpg`, `${V}/komodo.jpg`],
  top_cars_brands: [`${V}/ferrari_car.jpg`, `${V}/chiron.jpg`, `${V}/koenigsegg.jpg`, `${V}/porsche.png`, `${V}/lambo.png`, `${V}/mercedes_logo.png`, `${V}/bmw_logo.png`, `${V}/audi_logo.png`, `${V}/tesla_logo.png`, `${V}/toyota_logo.png`],
  top_aviation: [`${V}/dubai.jpg`, `${V}/tokyo.jpg`, `${V}/london.jpg`, `${V}/paris.jpg`, `${V}/golden_gate.jpg`, `${V}/burj_khalifa.jpg`, `${V}/riyadh.jpg`],
  top_arabic_lang: [`${V}/arabic_coffee.jpg`, `${V}/diriyah.jpg`, `${V}/alhambra.jpg`, `${V}/cordoba.jpg`, `${V}/cairo.jpg`, `${V}/riyadh.jpg`],
  top_proverbs: [`${V}/arabic_coffee.jpg`, `${V}/camel.jpg`, `${V}/falcon.jpg`, `${V}/diriyah.jpg`, `${V}/hegra.jpg`],
  top_poetry: [`${V}/arabic_coffee.jpg`, `${V}/camel.jpg`, `${V}/oryx.jpg`, `${V}/alhambra.jpg`, `${V}/diriyah.jpg`, `${V}/cairo.jpg`],
  top_logic: [`${V}/einstein.jpg`, `${V}/khwarizmi.jpg`, `${V}/newton.jpg`, `${V}/diamond.jpg`, `${V}/moon.jpg`, `${V}/starry_night.jpg`],

  // SCIENCE
  top_space: [`${V}/mars.jpg`, `${V}/jupiter.jpg`, `${V}/saturn.jpg`, `${V}/moon.jpg`, `${V}/sun.jpg`, `${V}/milky_way.jpg`, `${V}/iss.jpg`, `${V}/hubble.jpg`, `${V}/jwst.jpg`, `${V}/apollo11.jpg`, `${V}/neptune.jpg`, `${V}/venus.jpg`],
  top_physics: [`${V}/einstein.jpg`, `${V}/newton.jpg`, `${V}/tesla.jpg`, `${V}/galileo.jpg`, `${V}/curie.jpg`, `${V}/hubble.jpg`, `${V}/sun.jpg`],
  top_human_body: [`${V}/heart.jpg`, `${V}/ibn_sina.jpg`, `${V}/curie.jpg`, `${V}/diamond.jpg`],
  top_ai: [`${V}/python_logo.png`, `${V}/js_logo.png`, `${V}/cpp_logo.png`, `${V}/museum_future.jpg`, `${V}/tesla_logo.png`, `${V}/apple_logo.png`, `${V}/linux_tux.png`],
  top_chemistry: [`${V}/curie.jpg`, `${V}/diamond.jpg`, `${V}/volcano.jpg`, `${V}/saffron.jpg`, `${V}/sun.jpg`],
  top_biology: [`${V}/heart.jpg`, `${V}/octopus.jpg`, `${V}/blue_whale.jpg`, `${V}/seahorse.jpg`, `${V}/eagle.jpg`, `${V}/platypus.jpg`, `${V}/cheetah.jpg`, `${V}/komodo.jpg`],
  top_math: [`${V}/khwarizmi.jpg`, `${V}/newton.jpg`, `${V}/einstein.jpg`, `${V}/giza.jpg`, `${V}/colosseum.jpg`, `${V}/pisa.jpg`],
  top_medicine: [`${V}/ibn_sina.jpg`, `${V}/heart.jpg`, `${V}/curie.jpg`, `${V}/ibn_haytham.jpg`],
  top_oceans: [`${V}/blue_whale.jpg`, `${V}/white_shark.jpg`, `${V}/octopus.jpg`, `${V}/seahorse.jpg`, `${V}/niagara.jpg`, `${V}/penguin.jpg`],
  top_inventions: [`${V}/edison.jpg`, `${V}/tesla.jpg`, `${V}/ibn_firnas.jpg`, `${V}/ibn_haytham.jpg`, `${V}/apollo11.jpg`, `${V}/apple_logo.png`, `${V}/gameboy.jpg`],
  top_tech_devices: ['/assets/jamrain/top_tech_devices.png', `${V}/apple_logo.png`, `${V}/ps5.jpg`, `${V}/switch.jpg`, `${V}/gameboy.jpg`, `${V}/tesla_logo.png`, `${V}/linux_tux.png`],
  top_geology: [`${V}/volcano.jpg`, `${V}/everest.jpg`, `${V}/grand_canyon.jpg`, `${V}/diamond.jpg`, `${V}/mount_fuji.jpg`, `${V}/niagara.jpg`, `${V}/hegra.jpg`],
  top_energy: [`${V}/sun.jpg`, `${V}/volcano.jpg`, `${V}/tesla.jpg`, `${V}/tesla_logo.png`, `${V}/niagara.jpg`, `${V}/museum_future.jpg`],
  top_cybersecurity: ['/assets/jamrain/top_programming.png', `${V}/linux_tux.png`, `${V}/python_logo.png`, `${V}/js_logo.png`, `${V}/cpp_logo.png`, `${V}/apple_logo.png`],
  top_dinosaurs: [`${V}/trex.jpg`, `${V}/triceratops.jpg`, `${V}/velociraptor.jpg`, `${V}/stegosaurus.jpg`, `${V}/brachiosaurus.jpg`, `${V}/spinosaurus.jpg`],
  top_programming: ['/assets/jamrain/top_programming.png', `${V}/python_logo.png`, `${V}/js_logo.png`, `${V}/cpp_logo.png`, `${V}/linux_tux.png`, `${V}/apple_logo.png`],

  // FOOD
  top_saudi_food: [`${V}/kabsa.jpg`, `${V}/arabic_coffee.jpg`, `${V}/kunafa.jpg`, `${V}/hummus.jpg`, `${V}/shawarma.jpg`, `${V}/riyadh.jpg`, `${V}/diriyah.jpg`],
  top_arab_dishes: [`${V}/kabsa.jpg`, `${V}/shawarma.jpg`, `${V}/falafel.jpg`, `${V}/hummus.jpg`, `${V}/kunafa.jpg`, `${V}/baklava.jpg`, `${V}/arabic_coffee.jpg`],
  top_coffee: [`${V}/arabic_coffee.jpg`, `${V}/croissant.jpg`, `${V}/baklava.jpg`, `${V}/matcha.jpg`, `${V}/kunafa.jpg`],
  top_desserts: [`${V}/kunafa.jpg`, `${V}/baklava.jpg`, `${V}/croissant.jpg`, `${V}/matcha.jpg`, `${V}/arabic_coffee.jpg`],
  top_fruits: [`${V}/saffron.jpg`, `${V}/matcha.jpg`, `${V}/arabic_coffee.jpg`, `${V}/hummus.jpg`, `${V}/kunafa.jpg`],
  top_italian_food: [`${V}/pizza.jpg`, `${V}/colosseum.jpg`, `${V}/pisa.jpg`, `${V}/croissant.jpg`, `${F}/it.png`],
  top_asian_food: [`${V}/sushi.jpg`, `${V}/matcha.jpg`, `${V}/tokyo.jpg`, `${V}/mount_fuji.jpg`, `${V}/saffron.jpg`, `${F}/jp.png`],
  top_spices: [`${V}/saffron.jpg`, `${V}/kabsa.jpg`, `${V}/hummus.jpg`, `${V}/falafel.jpg`, `${V}/arabic_coffee.jpg`],
  top_fast_food: [`${V}/shawarma.jpg`, `${V}/pizza.jpg`, `${V}/falafel.jpg`, `${V}/sushi.jpg`, `${V}/croissant.jpg`],
  top_tea: [`${V}/matcha.jpg`, `${V}/arabic_coffee.jpg`, `${V}/baklava.jpg`, `${V}/tokyo.jpg`, `${V}/london.jpg`],
  top_breakfast: [`${V}/croissant.jpg`, `${V}/hummus.jpg`, `${V}/falafel.jpg`, `${V}/arabic_coffee.jpg`, `${V}/matcha.jpg`],
  top_snacks: [`${V}/shawarma.jpg`, `${V}/pizza.jpg`, `${V}/croissant.jpg`, `${V}/baklava.jpg`, `${V}/kunafa.jpg`],
  top_seafood: [`${V}/sushi.jpg`, `${V}/octopus.jpg`, `${V}/seahorse.jpg`, `${V}/white_shark.jpg`, `${V}/jeddah.jpg`],

  // SPORTS
  top_world_cup: [`${V}/wc_trophy.jpg`, `${V}/messi.jpg`, `${V}/ronaldo.jpg`, `${V}/pele.jpg`, `${F}/br.png`, `${F}/ar.png`, `${F}/fr.png`, `${F}/de.png`],
  top_roshn_league: ['/assets/jamrain/top_roshn_league.png', `${V}/hilal.png`, `${V}/nassr.png`, `${V}/ronaldo.jpg`, `${V}/riyadh.jpg`, `${V}/jeddah.jpg`],
  top_champions_league: ['/assets/jamrain/top_champions_league.png', `${V}/ucl_trophy.jpg`, `${V}/barca.png`, `${V}/bayern.png`, `${V}/messi.jpg`, `${V}/ronaldo.jpg`],
  top_football_legends: ['/assets/jamrain/top_football_legends.png', `${V}/messi.jpg`, `${V}/ronaldo.jpg`, `${V}/pele.jpg`, `${V}/wc_trophy.jpg`, `${V}/ucl_trophy.jpg`],
  top_basketball: ['/assets/jamrain/top_basketball.png', `${F}/us.png`, `${V}/liberty.jpg`, `${V}/golden_gate.jpg`],
  top_tennis: [`${V}/eiffel.jpg`, `${V}/london.jpg`, `${V}/sydney_opera.jpg`, `${V}/liberty.jpg`, `${F}/es.png`, `${F}/ch.png`],
  top_f1: ['/assets/jamrain/top_f1.png', `${V}/f1_car.jpg`, `${V}/ferrari_car.jpg`, `${V}/mercedes_logo.png`, `${V}/porsche.png`, `${V}/lambo.png`, `${V}/chiron.jpg`],
  top_combat: ['/assets/jamrain/top_combat.png', `${V}/muhammad_ali.jpg`, `${V}/riyadh.jpg`, `${V}/tokyo.jpg`, `${F}/us.png`],
  top_olympics: ['/assets/jamrain/top_olympics.png', `${V}/acropolis.jpg`, `${V}/eiffel.jpg`, `${V}/tokyo.jpg`, `${V}/muhammad_ali.jpg`, `${V}/london.jpg`],
  top_padel: [`${F}/es.png`, `${F}/ar.png`, `${V}/riyadh.jpg`, `${V}/dubai.jpg`, `${V}/sagrada_familia.jpg`],
  top_chess: [`${V}/einstein.jpg`, `${V}/khwarizmi.jpg`, `${F}/ru.png`, `${F}/in.png`, `${V}/london.jpg`],
  top_equestrian: [`${V}/diriyah.jpg`, `${V}/riyadh.jpg`, `${V}/camel.jpg`, `${V}/falcon.jpg`, `${V}/oryx.jpg`],
  top_swimming: [`${V}/white_shark.jpg`, `${V}/blue_whale.jpg`, `${V}/sydney_opera.jpg`, `${V}/seahorse.jpg`, `${V}/octopus.jpg`],
  top_saudi_national: ['/assets/jamrain/top_saudi_national.png', `${F}/sa.png`, `${V}/riyadh.jpg`, `${V}/jeddah.jpg`, `${V}/wc_trophy.jpg`],
  top_premier_league: ['/assets/jamrain/top_premier_league.png', `${V}/london.jpg`, `${V}/big_ben.jpg`, `${V}/tower_bridge.jpg`, `${F}/gb.png`],
  top_saudi_clubs: ['/assets/jamrain/top_saudi_clubs.png', `${V}/hilal.png`, `${V}/nassr.png`, `${V}/riyadh.jpg`, `${V}/jeddah.jpg`, `${F}/sa.png`],
  top_world_leagues: ['/assets/jamrain/top_world_leagues.png', `${V}/barca.png`, `${V}/bayern.png`, `${V}/ucl_trophy.jpg`, `${V}/messi.jpg`, `${V}/ronaldo.jpg`],

  // HISTORY
  top_saudi_history: [`${V}/diriyah.jpg`, `${V}/king_abdulaziz.jpg`, `${V}/riyadh.jpg`, `${V}/hegra.jpg`, `${V}/kaaba.jpg`, `${F}/sa.png`],
  top_diriyah: [`${V}/diriyah.jpg`, `${V}/king_abdulaziz.jpg`, `${V}/riyadh.jpg`, `${V}/arabic_coffee.jpg`, `${F}/sa.png`],
  top_islamic_golden_age: [`${V}/khwarizmi.jpg`, `${V}/ibn_sina.jpg`, `${V}/ibn_haytham.jpg`, `${V}/ibn_firnas.jpg`, `${V}/ibn_battuta.jpg`, `${V}/cordoba.jpg`, `${V}/alhambra.jpg`],
  top_andalus: [`${V}/alhambra.jpg`, `${V}/cordoba.jpg`, `${V}/sagrada_familia.jpg`, `${F}/es.png`],
  top_pharaohs: [`${V}/giza.jpg`, `${V}/cairo.jpg`, `${V}/nile.jpg`, `${F}/eg.png`],
  top_gulf_heritage: [`${V}/arabic_coffee.jpg`, `${V}/diriyah.jpg`, `${V}/camel.jpg`, `${V}/falcon.jpg`, `${V}/qaboos_mosque.jpg`, `${V}/palm_jumeirah.jpg`],
  top_ancient_civs: [`${V}/giza.jpg`, `${V}/colosseum.jpg`, `${V}/acropolis.jpg`, `${V}/petra.jpg`, `${V}/machu_picchu.jpg`, `${V}/chichen_itza.jpg`, `${V}/angkor_wat.jpg`, `${V}/moai.jpg`, `${V}/stonehenge.jpg`],
  top_explorers: [`${V}/ibn_battuta.jpg`, `${V}/amazon.jpg`, `${V}/everest.jpg`, `${V}/giza.jpg`, `${V}/petra.jpg`, `${V}/great_wall.jpg`],
  top_modern_history: [`${V}/apollo11.jpg`, `${V}/brandenburg.jpg`, `${V}/liberty.jpg`, `${V}/king_abdulaziz.jpg`, `${V}/eiffel.jpg`, `${V}/big_ben.jpg`],
  top_ww_history: [`${V}/brandenburg.jpg`, `${V}/big_ben.jpg`, `${V}/london.jpg`, `${V}/paris.jpg`, `${V}/tokyo.jpg`, `${V}/liberty.jpg`],
  top_arab_tribes: [`${V}/camel.jpg`, `${V}/falcon.jpg`, `${V}/diriyah.jpg`, `${V}/hegra.jpg`, `${V}/arabic_coffee.jpg`, `${V}/oryx.jpg`],
  top_silk_road: [`${V}/great_wall.jpg`, `${V}/istanbul.jpg`, `${V}/petra.jpg`, `${V}/saffron.jpg`, `${V}/camel.jpg`, `${V}/taj_mahal.jpg`],
  top_maritime: [`${V}/tower_bridge.jpg`, `${V}/jeddah.jpg`, `${V}/golden_gate.jpg`, `${V}/sydney_opera.jpg`, `${V}/nile.jpg`],
  top_abbasid_umayyad: [`${V}/dome_rock.jpg`, `${V}/cordoba.jpg`, `${V}/alhambra.jpg`, `${V}/khwarizmi.jpg`, `${V}/hagia_sophia.jpg`, `${V}/aqsa.jpg`],

  // GAMING
  top_fifa: ['/assets/jamrain/top_fifa.png', `${V}/wc_trophy.jpg`, `${V}/messi.jpg`, `${V}/ronaldo.jpg`, `${V}/ps5.jpg`],
  top_minecraft: ['/assets/jamrain/top_minecraft.png', `${V}/switch.jpg`, `${V}/ps5.jpg`, `${V}/gameboy.jpg`],
  top_fortnite: ['/assets/jamrain/top_fortnite.png', `${V}/ps5.jpg`, `${V}/switch.jpg`],
  top_gta: ['/assets/jamrain/top_gta.png', `${V}/ps5.jpg`, `${V}/golden_gate.jpg`, `${V}/liberty.jpg`],
  top_cod: ['/assets/jamrain/top_cod.png', `${V}/ps5.jpg`, `${V}/london.jpg`, `${V}/paris.jpg`],
  top_pubg: ['/assets/jamrain/top_pubg.png', `${V}/ps5.jpg`, `${V}/switch.jpg`],
  top_playstation: ['/assets/jamrain/top_playstation.png', `${V}/ps5.jpg`, `${V}/tokyo.jpg`, `${V}/gameboy.jpg`],
  top_nintendo: ['/assets/jamrain/top_nintendo.png', `${V}/switch.jpg`, `${V}/gameboy.jpg`, `${V}/tokyo.jpg`, `${V}/mount_fuji.jpg`],
  top_souls: ['/assets/jamrain/top_souls.png', `${V}/ps5.jpg`, `${V}/stonehenge.jpg`, `${V}/colosseum.jpg`, `${V}/tokyo.jpg`],
  top_esports: [`${V}/riyadh.jpg`, `${V}/ps5.jpg`, `${V}/tokyo.jpg`, `${V}/switch.jpg`, '/assets/jamrain/top_rlcs.png', '/assets/jamrain/top_valorant.png'],
  top_baloot: [`${V}/arabic_coffee.jpg`, `${V}/riyadh.jpg`, `${V}/diriyah.jpg`, `${V}/jeddah.jpg`, `${F}/sa.png`],
  top_retro_games: [`${V}/gameboy.jpg`, `${V}/switch.jpg`, `${V}/ps5.jpg`, `${V}/tokyo.jpg`],
  top_rlcs: ['/assets/jamrain/top_rlcs.png', `${V}/f1_car.jpg`, `${V}/ps5.jpg`, `${V}/riyadh.jpg`],
  top_valorant: ['/assets/jamrain/top_valorant.png', `${V}/tokyo.jpg`, `${V}/paris.jpg`, `${V}/ps5.jpg`],
  top_overwatch: ['/assets/jamrain/top_overwatch.png', `${V}/tokyo.jpg`, `${V}/paris.jpg`, `${V}/eiffel.jpg`, `${V}/london.jpg`],
  top_story_rpg: [`${V}/ps5.jpg`, `${V}/switch.jpg`, `${V}/gameboy.jpg`, `${V}/tokyo.jpg`, `${V}/stonehenge.jpg`],

  // CINEMA & MEDIA
  top_arab_cinema: [`${V}/cairo.jpg`, `${V}/giza.jpg`, `${V}/riyadh.jpg`, `${V}/jeddah.jpg`, `${V}/dubai.jpg`],
  top_hollywood: [`${V}/golden_gate.jpg`, `${V}/liberty.jpg`, `${V}/grand_canyon.jpg`, `${F}/us.png`],
  top_anime: [`${V}/tokyo.jpg`, `${V}/mount_fuji.jpg`, `${F}/jp.png`, '/assets/jamrain/top_one_piece.png'],
  top_gulf_drama: [`${V}/riyadh.jpg`, `${V}/dubai.jpg`, `${V}/jeddah.jpg`, `${V}/arabic_coffee.jpg`, `${F}/kw.png`, `${F}/sa.png`],
  top_global_series: [`${V}/liberty.jpg`, `${V}/london.jpg`, `${V}/paris.jpg`, `${V}/tokyo.jpg`, `${V}/big_ben.jpg`],
  top_spacetoon: ['/assets/jamrain/top_spacetoon.png', `${V}/tokyo.jpg`, `${V}/mount_fuji.jpg`],
  top_animation: ['/assets/jamrain/top_animation.png', '/assets/jamrain/top_disney.png', `${V}/tokyo.jpg`],
  top_superheroes: ['/assets/jamrain/top_superheroes.png', '/assets/jamrain/top_marvel.png', `${V}/liberty.jpg`],
  top_disney: ['/assets/jamrain/top_disney.png', '/assets/jamrain/top_animation.png', `${V}/paris.jpg`],
  top_comedy_shows: [`${V}/cairo.jpg`, `${V}/riyadh.jpg`, `${V}/dubai.jpg`, `${V}/london.jpg`, `${V}/arabic_coffee.jpg`],
  top_documentaries: [`${V}/everest.jpg`, `${V}/amazon.jpg`, `${V}/blue_whale.jpg`, `${V}/volcano.jpg`, `${V}/jwst.jpg`, `${V}/petra.jpg`, `${V}/giza.jpg`],
  top_youtube_creators: [
    '/assets/jamrain/top_youtube_creators.png',
    `${Y}/banderitax.jpg`,
    `${Y}/thmanyah.jpg`,
    `${Y}/joehattab.jpg`,
    `${Y}/mrbeast.jpg`,
    `${Y}/pewdiepie.jpg`,
    `${Y}/markrober.jpg`,
    `${Y}/mkbhd.jpg`,
    `${Y}/dudeperfect.jpg`,
    `${Y}/kurzgesagt.jpg`,
    `${Y}/veritasium.jpg`,
    `${Y}/vsauce.jpg`,
    `${Y}/tseries.jpg`,
  ],
  top_kurulus_osman: [`${V}/istanbul.jpg`, `${V}/hagia_sophia.jpg`, `${F}/tr.png`],
  top_marvel: ['/assets/jamrain/top_marvel.png', '/assets/jamrain/top_superheroes.png', `${V}/liberty.jpg`],
  top_one_piece: ['/assets/jamrain/top_one_piece.png', `${V}/tokyo.jpg`, `${V}/mount_fuji.jpg`],
  top_naruto: [`${V}/tokyo.jpg`, `${V}/mount_fuji.jpg`, `${F}/jp.png`],
  top_pixar_disney: ['/assets/jamrain/top_disney.png', '/assets/jamrain/top_animation.png', `${V}/paris.jpg`],
  top_almajd_network: ['/assets/jamrain/top_almajd_network.png', `${A}/almajd_network.png`, `${A}/almajd_tv.png`, `${A}/doc.jpg`, `${A}/masa.jpg`],
  top_arabic_podcasts: ['/assets/jamrain/top_arabic_podcasts.png', `${Y}/thmanyah.jpg`, `${V}/riyadh.jpg`, `${F}/sa.png`, `${F}/kw.png`],
};

export const SECTION_FALLBACK_IMAGES: Record<string, string[]> = {
  sec_religion: [`${V}/kaaba.jpg`, `${V}/nabawi.jpg`, `${V}/haram.jpg`, `${V}/aqsa.jpg`],
  sec_culture: [`${V}/eiffel.jpg`, `${V}/riyadh.jpg`, `${V}/petra.jpg`, `${V}/arabic_coffee.jpg`],
  sec_science: [`${V}/einstein.jpg`, `${V}/mars.jpg`, `${V}/jwst.jpg`, `${V}/heart.jpg`],
  sec_food: [`${V}/kabsa.jpg`, `${V}/shawarma.jpg`, `${V}/pizza.jpg`, `${V}/kunafa.jpg`],
  sec_sports: [`${V}/wc_trophy.jpg`, `${V}/ucl_trophy.jpg`, `${V}/f1_car.jpg`, `${V}/riyadh.jpg`],
  sec_history: [`${V}/diriyah.jpg`, `${V}/giza.jpg`, `${V}/alhambra.jpg`, `${V}/colosseum.jpg`],
  sec_gaming: [`${V}/ps5.jpg`, `${V}/switch.jpg`, `${V}/gameboy.jpg`, `${V}/tokyo.jpg`],
  sec_cinema: [`${V}/cairo.jpg`, `${V}/tokyo.jpg`, `${V}/liberty.jpg`, `${V}/istanbul.jpg`],
};

// Non-spoiling contextual keywords matched ONLY against the question text (never the answer!).
const SAFE_QUESTION_KEYWORDS: Array<{ terms: string[]; img: string }> = [
  // YouTube creators already explicitly named in the question
  { terms: ['مستر بيست', 'mrbeast'], img: `${Y}/mrbeast.jpg` },
  { terms: ['بندريتا', 'banderitax'], img: `${Y}/banderitax.jpg` },
  { terms: ['ثمانية', 'بودكاست فنجان', 'thmanyah'], img: `${Y}/thmanyah.jpg` },
  { terms: ['جو حطاب', 'joe hattab'], img: `${Y}/joehattab.jpg` },
  { terms: ['بيوديباي', 'pewdiepie'], img: `${Y}/pewdiepie.jpg` },
  { terms: ['مارك روبر', 'mark rober'], img: `${Y}/markrober.jpg` },
  { terms: ['إم كي بي إتش دي', 'mkbhd', 'ماركيز براونلي'], img: `${Y}/mkbhd.jpg` },
  { terms: ['دود بيرفكت', 'dude perfect'], img: `${Y}/dudeperfect.jpg` },
  { terms: ['كورزغيساغت', 'kurzgesagt'], img: `${Y}/kurzgesagt.jpg` },
  { terms: ['فيريتاسيوم', 'veritasium'], img: `${Y}/veritasium.jpg` },
  { terms: ['في سوس', 'vsauce'], img: `${Y}/vsauce.jpg` },
  { terms: ['تي سيريز', 't-series'], img: `${Y}/tseries.jpg` },

  // Al-Majd channels explicitly mentioned in the question
  { terms: ['ماسة المجد', 'قناة ماسة'], img: `${A}/masa.jpg` },
  { terms: ['المجد الوثائقية'], img: `${A}/doc.jpg` },
  { terms: ['المجد العامة'], img: `${A}/almajd_tv.png` },

  // Countries explicitly mentioned in the question text
  { terms: ['المملكة العربية السعودية', 'السعودية', 'السعودي', 'السعوديين'], img: `${F}/sa.png` },
  { terms: ['مصر', 'المصري', 'المصرية'], img: `${F}/eg.png` },
  { terms: ['الإمارات', 'الإماراتي', 'الإماراتية'], img: `${F}/ae.png` },
  { terms: ['الكويت', 'الكويتي', 'الكويتية'], img: `${F}/kw.png` },
  { terms: ['قطر', 'القطري'], img: `${F}/qa.png` },
  { terms: ['البحرين', 'البحريني'], img: `${F}/bh.png` },
  { terms: ['عُمان', 'سلطنة عمان', 'العماني'], img: `${F}/om.png` },
  { terms: ['الأردن', 'الأردني'], img: `${F}/jo.png` },
  { terms: ['سوريا', 'السوري', 'السورية'], img: `${F}/sy.png` },
  { terms: ['العراق', 'العراقي', 'العراقية'], img: `${F}/iq.png` },
  { terms: ['لبنان', 'اللبناني'], img: `${F}/lb.png` },
  { terms: ['المغرب', 'المغربي', 'المغربية'], img: `${F}/ma.png` },
  { terms: ['الجزائر', 'الجزائري'], img: `${F}/dz.png` },
  { terms: ['تونس', 'التونسي'], img: `${F}/tn.png` },
  { terms: ['ليبيا', 'الليبي'], img: `${F}/ly.png` },
  { terms: ['اليمن', 'اليمني'], img: `${F}/ye.png` },
  { terms: ['السودان', 'السوداني'], img: `${F}/sd.png` },
  { terms: ['اليابان', 'الياباني', 'اليابانية'], img: `${F}/jp.png` },
  { terms: ['كوريا الجنوبية', 'كوريا', 'الكوري'], img: `${F}/kr.png` },
  { terms: ['الصين', 'الصيني', 'الصينية'], img: `${F}/cn.png` },
  { terms: ['الهند', 'الهندي', 'الهندية'], img: `${F}/in.png` },
  { terms: ['تركيا', 'التركي', 'التركية', 'عثمان'], img: `${F}/tr.png` },
  { terms: ['فرنسا', 'الفرنسي', 'الفرنسية'], img: `${F}/fr.png` },
  { terms: ['إيطاليا', 'الإيطالي', 'الإيطالية'], img: `${F}/it.png` },
  { terms: ['إسبانيا', 'الإسباني', 'الأندلس'], img: `${F}/es.png` },
  { terms: ['ألمانيا', 'الألماني', 'الألمانية'], img: `${F}/de.png` },
  { terms: ['بريطانيا', 'المملكة المتحدة', 'البريطاني'], img: `${F}/gb.png` },
  { terms: ['الولايات المتحدة', 'أمريكا', 'الأمريكي'], img: `${F}/us.png` },
  { terms: ['البرازيل', 'البرازيلي'], img: `${F}/br.png` },
  { terms: ['الأرجنتين', 'الأرجنتيني'], img: `${F}/ar.png` },
  { terms: ['البرتغال', 'البرتغالي'], img: `${F}/pt.png` },
  { terms: ['روسيا', 'الروسي'], img: `${F}/ru.png` },
  { terms: ['هولندا', 'الهولندي'], img: `${F}/nl.png` },
  { terms: ['السويد', 'السويدي'], img: `${F}/se.png` },
  { terms: ['سويسرا', 'السويسري'], img: `${F}/ch.png` },
  { terms: ['كندا', 'الكندي'], img: `${F}/ca.png` },
  { terms: ['أستراليا', 'الأسترالي'], img: `${F}/au.png` },
  { terms: ['المكسيك', 'المكسيكي'], img: `${F}/mx.png` },
  { terms: ['اليونان', 'اليوناني'], img: `${F}/gr.png` },
];

export function resolveQuestionVisualImage(
  questionText: string,
  topicId: string,
  sectionId: string,
  seedIndex: number,
  coverImage?: string
): string {
  const lowerQ = questionText.toLowerCase();

  // Never swap/add a misleading keyword image on questions asking to identify a logo/image directly.
  const isGuessImageQ =
    lowerQ.includes('هذا الشعار') ||
    lowerQ.includes('في الصورة') ||
    lowerQ.includes('هذا العلم') ||
    lowerQ.includes('بشعارها');

  if (!isGuessImageQ) {
    // Only use creator/Al-Majd exact-name matches first, and country flags as gentle ambient context.
    for (const rule of SAFE_QUESTION_KEYWORDS) {
      if (rule.terms.some((t) => lowerQ.includes(t.toLowerCase()))) {
        // Avoid accidentally using a country flag if the question asks "من أي دولة" or "ما جنسية"
        const isNationalityQ =
          lowerQ.includes('ما جنسية') ||
          lowerQ.includes('أي دولة') ||
          lowerQ.includes('أي بلد') ||
          lowerQ.includes('علم أي');
        if (isNationalityQ && rule.img.includes('/q/flags/')) continue;
        return rule.img;
      }
    }
  }

  const pool: string[] = [];
  if (TOPIC_EXTRA_IMAGES[topicId]?.length) {
    pool.push(...TOPIC_EXTRA_IMAGES[topicId]);
  }
  if (coverImage && !pool.includes(coverImage)) {
    pool.unshift(coverImage);
  }
  if (pool.length === 0 && SECTION_FALLBACK_IMAGES[sectionId]?.length) {
    pool.push(...SECTION_FALLBACK_IMAGES[sectionId]);
  }
  if (pool.length === 0) {
    return `${V}/diriyah.jpg`;
  }

  return pool[Math.abs(seedIndex) % pool.length];
}
