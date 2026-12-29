import { getLanguageByCode } from './languages';

export type OfflinePackCategory = 'medical' | 'emergency' | 'transit' | 'dining' | 'hotel';

export interface OfflinePhraseEntry {
  id: string;
  category: OfflinePackCategory;
  english: string;
  translated: string;
  pronunciation: string;
  keywords: string[];
  note: string;
}

export interface OfflineLanguagePack {
  langCode: string;
  version: string;
  regionLabel: string;
  entries: OfflinePhraseEntry[];
}

export interface OfflineTranslationMatch {
  translatedText: string;
  pronunciation: string;
  /** The saved phrase that `translatedText` actually translates. */
  matchedSource: string;
  /** False when the saved phrase says something different from (or more than) the input. */
  isExact: boolean;
  category: OfflinePackCategory;
  note: string;
  confidence: number;
  usedPackCodes: string[];
}

export const OFFLINE_PACK_STORAGE_KEY = 'verba_offline_packs_v1';
export const OFFLINE_MODE_STORAGE_KEY = 'verba_offline_mode_v1';

export const OFFLINE_LANGUAGE_PACKS: OfflineLanguagePack[] = [
  {
    langCode: 'ja',
    version: '1.2.0',
    regionLabel: 'Japan · Tokyo, Kyoto & Osaka',
    entries: [
      {
        id: 'ja_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: '医者が必要です。救急車を呼んでください。',
        pronunciation: 'Isha ga hitsuyou desu. Kyuukyuusha wo yonde kudasai.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'help', 'sick'],
        note: 'Emergency ambulance number in Japan is 119.',
      },
      {
        id: 'ja_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: 'ピーナッツとナッツ類に重いアレルギーがあります。これはナッツが入っていますか？',
        pronunciation: 'Piinattsu to nattsurui ni omoi arerugii ga arimasu.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'Show screen clearly to kitchen staff before ordering.',
      },
      {
        id: 'ja_med_3',
        category: 'medical',
        english: 'Where is the nearest open pharmacy? I need fever or pain medicine.',
        translated: '一番近くで開いている薬局はどこですか？解熱剤か痛み止めが必要です。',
        pronunciation: 'Ichiban chikaku de aite iru yakkyoku wa doko desu ka?',
        keywords: ['pharmacy', 'medicine', 'fever', 'pain', 'drugstore', 'painkiller'],
        note: 'Ask for "yakkyoku" (薬局) for a licensed pharmacist.',
      },
      {
        id: 'ja_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: '助けてください。パスポートと財布をなくしました。',
        pronunciation: 'Tasukete kudasai. Pasupooto to saifu wo nakushimashita.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'Visit the nearest "koban" (police box) or dial 110 for police.',
      },
      {
        id: 'ja_emg_2',
        category: 'emergency',
        english: 'Where is the nearest police station or embassy?',
        translated: '一番近い警察署か交番はどこですか？',
        pronunciation: 'Ichiban chikai keisatsusho ka kouban wa doko desu ka?',
        keywords: ['police', 'station', 'embassy', 'koban', 'report'],
        note: 'Neighborhood police boxes ("koban") assist with lost items and directions.',
      },
      {
        id: 'ja_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: '次の空港行きの特急電車は何番線から出発しますか？',
        pronunciation: 'Tsugi no kuukou-yuki no tokkyuu densha wa nanbansen kara shuppatsu shimasu ka?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: 'Platform numbers end in "-bansen" (番線).',
      },
      {
        id: 'ja_trn_2',
        category: 'transit',
        english: 'Where can I buy a train ticket or recharge my transit card?',
        translated: '電車の切符はどこで買えますか？ICカードにチャージしたいです。',
        pronunciation: 'Densha no kippu wa doko de kaemasu ka? IC kaado ni chaaji shitai desu.',
        keywords: ['ticket', 'train', 'recharge', 'card', 'suica', 'pasmo', 'buy'],
        note: 'IC recharge machines accept cash even when ticket gates are busy.',
      },
      {
        id: 'ja_trn_3',
        category: 'transit',
        english: 'Please take me to this address by taxi.',
        translated: 'タクシーでこの住所までお願いします。',
        pronunciation: 'Takushii de kono juusho made onegaishimasu.',
        keywords: ['taxi', 'address', 'driver', 'take me', 'ride'],
        note: 'Rear taxi doors open and close automatically in Japan.',
      },
      {
        id: 'ja_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: '2名です。クレジットカードは使えますか？それとも現金のみですか？',
        pronunciation: 'Nimei desu. Kurejitto kaado wa tsukaemasu ka? Soretomo genkin nomi desu ka?',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Tipping is not customary in Japan.',
      },
      {
        id: 'ja_htl_1',
        category: 'hotel',
        english: 'I have a reservation. Could I leave my luggage before check-in?',
        translated: '予約をしています。チェックイン前に荷物を預かっていただけますか？',
        pronunciation: 'Yoyaku wo shite imasu. Chekku-in mae ni nimotsu wo azukatte itadakemasu ka?',
        keywords: ['hotel', 'reservation', 'luggage', 'bag', 'check-in', 'checkin'],
        note: 'Have your passport ready; hotels are required by law to photocopy it.',
      },
    ],
  },
  {
    langCode: 'es',
    version: '1.2.0',
    regionLabel: 'Spain & Latin America',
    entries: [
      {
        id: 'es_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: 'Necesito un médico. Por favor, llame a una ambulancia.',
        pronunciation: 'Neh-seh-SEE-toh oon MEH-dee-koh. Por fah-VOR, YAH-meh ah OO-nah ahm-boo-LAHN-syah.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'Dial 112 in Spain or 911 in Mexico for emergency services.',
      },
      {
        id: 'es_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: 'Tengo una alergia grave a los cacahuetes y frutos secos. ¿Este plato contiene frutos secos?',
        pronunciation: 'TEN-goh OO-nah ah-LEHR-hyah GRAH-beh ah lohs kah-kah-WEH-tehs.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'In Latin America, peanuts are also called "maní".',
      },
      {
        id: 'es_med_3',
        category: 'medical',
        english: 'Where is the nearest open pharmacy? I need fever or pain medicine.',
        translated: '¿Dónde está la farmacia abierta más cercana? Necesito medicina para la fiebre o el dolor.',
        pronunciation: 'DOHN-deh ehs-TAH lah far-MAH-syah ah-BYEHR-tah mahs sehr-KAH-nah?',
        keywords: ['pharmacy', 'medicine', 'fever', 'pain', 'drugstore', 'painkiller'],
        note: 'Look for a glowing green cross sign ("Farmacia de guardia" is open 24h).',
      },
      {
        id: 'es_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: 'Por favor, ayúdeme. Perdí mi pasaporte y mi cartera.',
        pronunciation: 'Por fah-VOR, ah-YOO-deh-meh. Pehr-DEE mee pah-sah-POR-teh ee mee kar-TEH-rah.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'Request a "denuncia" (police report) for insurance and embassy replacement.',
      },
      {
        id: 'es_emg_2',
        category: 'emergency',
        english: 'Where is the nearest police station or embassy?',
        translated: '¿Dónde está la comisaría de policía o la embajada más cercana?',
        pronunciation: 'DOHN-deh ehs-TAH lah koh-mee-sah-REE-ah deh poh-lee-SEE-ah?',
        keywords: ['police', 'station', 'embassy', 'report'],
        note: 'Police stations are called "Comisaría" in Spain and "Estación de policía" in LatAm.',
      },
      {
        id: 'es_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: '¿De qué andén sale el próximo tren al aeropuerto?',
        pronunciation: 'Deh keh ahn-DEHN SAH-leh ehl PROK-see-moh trehn ahl ah-eh-roh-PWEHR-toh?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: '"Andén" means railway platform; "puerta" means airport gate.',
      },
      {
        id: 'es_trn_2',
        category: 'transit',
        english: 'Where can I buy a train ticket or recharge my transit card?',
        translated: '¿Dónde puedo comprar un billete de tren o recargar mi tarjeta de transporte?',
        pronunciation: 'DOHN-deh PWEH-doh kohm-PRAR oon bee-YEH-teh deh trehn?',
        keywords: ['ticket', 'train', 'recharge', 'card', 'metro', 'buy'],
        note: 'In Latin America, "boleto" is commonly used instead of "billete".',
      },
      {
        id: 'es_trn_3',
        category: 'transit',
        english: 'Please take me to this address by taxi.',
        translated: 'Por favor, lléveme a esta dirección en taxi.',
        pronunciation: 'Por fah-VOR, YEH-beh-meh ah EHS-tah dee-rehk-SYOHN.',
        keywords: ['taxi', 'address', 'driver', 'take me', 'ride'],
        note: 'Ask "¿Tiene taxímetro?" to confirm the meter is running.',
      },
      {
        id: 'es_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: 'Una mesa para dos, por favor. ¿Aceptan tarjeta de crédito o solo efectivo?',
        pronunciation: 'OO-nah MEH-sah PAH-rah dohs, por fah-VOR.',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Ask "La cuenta, por favor" when ready for the bill.',
      },
      {
        id: 'es_htl_1',
        category: 'hotel',
        english: 'I have a reservation. Could I leave my luggage before check-in?',
        translated: 'Tengo una reserva. ¿Puedo dejar mi equipaje antes del check-in?',
        pronunciation: 'TEN-goh OO-nah reh-SEHR-bah. PWEH-doh deh-HAR mee eh-kee-PAH-heh?',
        keywords: ['hotel', 'reservation', 'luggage', 'bag', 'check-in', 'checkin'],
        note: 'Front desk staff are usually available 24/7 for luggage storage.',
      },
    ],
  },
  {
    langCode: 'fr',
    version: '1.2.0',
    regionLabel: 'France, Belgium, Switzerland & Québec',
    entries: [
      {
        id: 'fr_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: "J'ai besoin d'un médecin. S'il vous plaît, appelez une ambulance.",
        pronunciation: 'Zhay buh-zwan duhn mayd-san. Seel voo play, ahp-lay oon ahm-boo-lahns.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'Dial 15 (SAMU) or 112 across France and the EU for medical emergencies.',
      },
      {
        id: 'fr_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: "J'ai une allergie grave aux arachides et aux noix. Est-ce que ce plat en contient ?",
        pronunciation: 'Zhay oon ah-lehr-zhee grahv ohz ah-rah-sheed ay oh nwah.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'French restaurants are legally required to list the 14 major allergens.',
      },
      {
        id: 'fr_med_3',
        category: 'medical',
        english: 'Where is the nearest open pharmacy? I need fever or pain medicine.',
        translated: "Où est la pharmacie ouverte la plus proche ? J'ai besoin d'un médicament contre la fièvre ou la douleur.",
        pronunciation: 'Oo ay lah far-mah-see oo-vehrt lah ploo prosh?',
        keywords: ['pharmacy', 'medicine', 'fever', 'pain', 'drugstore', 'painkiller'],
        note: 'Always begin with "Bonjour" before asking your question.',
      },
      {
        id: 'fr_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: "Aidez-moi s'il vous plaît. J'ai perdu mon passeport et mon portefeuille.",
        pronunciation: 'Eh-day mwah seel voo play. Zhay pehr-doo mohn pahs-por.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'Dial 17 for police in France or visit the nearest Commissariat.',
      },
      {
        id: 'fr_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: "De quelle voie part le prochain train pour l'aéroport ?",
        pronunciation: 'Duh kehl vwah par luh proh-shan tran poor lah-eh-roh-por?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: 'TGV platform numbers ("voie") are posted roughly 20 minutes before departure.',
      },
      {
        id: 'fr_trn_2',
        category: 'transit',
        english: 'Where can I buy a train ticket or recharge my transit card?',
        translated: 'Où puis-je acheter un billet de train ou recharger ma carte de transport ?',
        pronunciation: 'Oo pweezh ahsh-tay uhn bee-yay duh tran?',
        keywords: ['ticket', 'train', 'recharge', 'card', 'metro', 'buy'],
        note: 'Remember to validate paper regional tickets before boarding.',
      },
      {
        id: 'fr_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: "Bonjour, une table pour deux s'il vous plaît. Acceptez-vous la carte bancaire ?",
        pronunciation: 'Bohn-zhoor, oon tah-bluh poor duh seel voo play.',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Service is already included ("service compris") in France.',
      },
      {
        id: 'fr_htl_1',
        category: 'hotel',
        english: 'I have a reservation. Could I leave my luggage before check-in?',
        translated: "Bonjour, j'ai une réservation. Puis-je déposer mes bagages avant l'enregistrement ?",
        pronunciation: 'Bohn-zhoor, zhay oon ray-zehr-vah-syohn.',
        keywords: ['hotel', 'reservation', 'luggage', 'bag', 'check-in', 'checkin'],
        note: 'Opening with "Bonjour" is essential etiquette in French hospitality.',
      },
    ],
  },
  {
    langCode: 'zh',
    version: '1.2.0',
    regionLabel: 'Mandarin · China, Taiwan & Singapore',
    entries: [
      {
        id: 'zh_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: '我需要医生。请帮我叫救护车。',
        pronunciation: 'Wǒ xūyào yīshēng. Qǐng bāng wǒ jiào jiùhùchē.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'Emergency ambulance number is 120 in mainland China and 119 in Taiwan.',
      },
      {
        id: 'zh_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: '我对花生和坚果严重过敏。这道菜里有坚果吗？',
        pronunciation: 'Wǒ duì huāshēng hé jiānguǒ yánzhòng guòmǐn.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'Also ask about peanut oil ("huāshēng yóu", 花生油) in stir-fries.',
      },
      {
        id: 'zh_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: '请帮帮我。我的护照和钱包丢了。',
        pronunciation: 'Qǐng bāngbāng wǒ. Wǒ de hùzhào hé qiánbāo diū le.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'Dial 110 for police assistance.',
      },
      {
        id: 'zh_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: '请问去机场的下一班快车在几号站台？',
        pronunciation: 'Qǐngwèn qù jīchǎng de xià yī bān kuàichē zài jǐ hào zhàntái?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: 'High-speed rail stations require passport check at security gates.',
      },
      {
        id: 'zh_trn_2',
        category: 'transit',
        english: 'Where can I buy a train ticket or recharge my transit card?',
        translated: '请问在哪里买火车票或给交通卡充值？',
        pronunciation: 'Qǐngwèn zài nǎlǐ mǎi huǒchēpiào?',
        keywords: ['ticket', 'train', 'recharge', 'card', 'metro', 'buy'],
        note: 'Passport is required when purchasing intercity train tickets.',
      },
      {
        id: 'zh_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: '两位，谢谢。请问可以刷信用卡，还是只收现金？',
        pronunciation: 'Liǎng wèi, xièxie. Qǐngwèn kěyǐ shuā xìnyòngkǎ ma?',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Mobile pay (Alipay/WeChat) is widely preferred; carry small cash as backup.',
      },
      {
        id: 'zh_htl_1',
        category: 'hotel',
        english: 'I have a reservation. Could I leave my luggage before check-in?',
        translated: '我有预订。入住前可以先寄存行李吗？',
        pronunciation: 'Wǒ yǒu yùdìng. Rùzhù qián kěyǐ xiān jìcún xínglǐ ma?',
        keywords: ['hotel', 'reservation', 'luggage', 'bag', 'check-in', 'checkin'],
        note: 'Keep your luggage claim tag until pickup.',
      },
    ],
  },
  {
    langCode: 'ko',
    version: '1.2.0',
    regionLabel: 'South Korea · Seoul & Busan',
    entries: [
      {
        id: 'ko_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: '의사가 필요합니다. 구급차를 불러 주세요.',
        pronunciation: 'Uisaga piryohamnida. Gugeupchareul bulleo juseyo.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'Dial 119 for emergency ambulance and fire rescue in South Korea.',
      },
      {
        id: 'ko_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: '땅콩과 견과류 심한 알레르기가 있어요. 이 음식에 견과류가 들어 있나요?',
        pronunciation: 'Ttangkong-gwa gyeongwaryu simhan allereugiga isseoyo.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'Specify sesame oil ("chamgireum") separately if also allergic.',
      },
      {
        id: 'ko_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: '도와주세요. 여권과 지갑을 잃어버렸어요.',
        pronunciation: 'Dowajuseyo. Yeogwon-gwa jigabeul ireobeoryeosseoyo.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'Dial 112 for police or 1330 for 24/7 Korea Travel Helpline.',
      },
      {
        id: 'ko_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: '다음 공항행 직통 열차는 몇 번 승강장에서 출발하나요?',
        pronunciation: 'Daeum gonghang-haeng jiktong yeolchaneun myeot beon seunggangjang-eseo chulbalhanayo?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: 'AREX Express runs nonstop between Seoul Station and Incheon Airport.',
      },
      {
        id: 'ko_trn_2',
        category: 'transit',
        english: 'Where can I buy a train ticket or recharge my transit card?',
        translated: '기차표는 어디서 사나요? 티머니 카드를 충전하고 싶어요.',
        pronunciation: 'Gichapyoneun eodiseo sanayo? T-money kadeureul chungjeonhago sipeoyo.',
        keywords: ['ticket', 'train', 'recharge', 'card', 't-money', 'buy'],
        note: 'T-money cards can be recharged at convenience stores and subway kiosks.',
      },
      {
        id: 'ko_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: '두 명입니다. 신용카드 결제 되나요, 아니면 현금만 되나요?',
        pronunciation: 'Du myeong-imnida. Sinyongkadeu gyeolje doenayo?',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Credit cards are accepted almost everywhere; tipping is not expected.',
      },
    ],
  },
  {
    langCode: 'de',
    version: '1.2.0',
    regionLabel: 'Germany, Austria & Switzerland',
    entries: [
      {
        id: 'de_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: 'Ich brauche einen Arzt. Bitte rufen Sie einen Krankenwagen.',
        pronunciation: 'Ikh BROW-kheh EYE-nen Artst. BIT-teh ROO-fen zee EYE-nen KRANK-en-vah-gen.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'Dial 112 across Germany, Austria, and Switzerland for medical emergencies.',
      },
      {
        id: 'de_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: 'Ich habe eine schwere Erdnuss- und Nussallergie. Enthält dieses Gericht Nüsse?',
        pronunciation: 'Ikh HAH-beh EYE-neh SHVEH-reh EHRT-noos oont NOOS-ah-lehr-gee.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'Menus often mark allergens with letters or numbers in the footer.',
      },
      {
        id: 'de_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: 'Bitte helfen Sie mir. Ich habe meinen Reisepass und mein Portemonnaie verloren.',
        pronunciation: 'BIT-teh HEL-fen zee meer. Ikh HAH-beh MY-nen RYE-zeh-pahs fehr-LOH-ren.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'Dial 110 for police in Germany.',
      },
      {
        id: 'de_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: 'Von welchem Gleis fährt der nächste Zug zum Flughafen ab?',
        pronunciation: 'Fon VEL-khem Glice fehrt dehr NEKH-steh Tsoog tsoom FLOOG-hah-fen ahp?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: 'Listen for "Gleisänderung" (last-minute platform change announcements).',
      },
      {
        id: 'de_trn_2',
        category: 'transit',
        english: 'Where can I buy a train ticket or recharge my transit card?',
        translated: 'Wo kann ich eine Fahrkarte kaufen oder meine Transitkarte aufladen?',
        pronunciation: 'Voh kahn ikh EYE-neh FAR-kar-teh KOW-fen?',
        keywords: ['ticket', 'train', 'recharge', 'card', 'buy'],
        note: 'Validate paper transit tickets at yellow/red stamping boxes before boarding.',
      },
      {
        id: 'de_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: 'Einen Tisch für zwei, bitte. Akzeptieren Sie Kreditkarten oder nur Bargeld?',
        pronunciation: 'EYE-nen Tish fyoor tsvye, BIT-teh. Ahk-tsep-TEE-ren zee Kreh-DEET-kar-ten?',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Smaller cafés and bakeries in Germany may be "nur Barzahlung" (cash only).',
      },
    ],
  },
  {
    langCode: 'it',
    version: '1.2.0',
    regionLabel: 'Italy & Ticino',
    entries: [
      {
        id: 'it_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: "Ho bisogno di un medico. Per favore, chiami un'ambulanza.",
        pronunciation: 'Oh bee-ZOH-nyoh dee oon MEH-dee-koh. Pehr fah-VOH-reh, KYAH-mee oon ahm-boo-LAHN-tsah.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'Dial 112 (EU emergency) or 118 (ambulance) in Italy.',
      },
      {
        id: 'it_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: 'Ho una grave allergia alle arachidi e alla frutta a guscio. Questo piatto contiene noci?',
        pronunciation: 'Oh OO-nah GRAH-veh ah-lehr-JEE-ah ah-leh ah-RAH-kee-dee.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'Pesto and pastries frequently contain pine nuts, almonds, or hazelnuts.',
      },
      {
        id: 'it_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: 'Per favore, mi aiuti. Ho perso il passaporto e il portafoglio.',
        pronunciation: 'Pehr fah-VOH-reh, mee ah-YOO-tee. Oh PEHR-soh eel pahs-sah-POR-toh.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'File a report ("denuncia") with Polizia or Carabinieri.',
      },
      {
        id: 'it_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: "Da quale binario parte il prossimo treno per l'aeroporto?",
        pronunciation: 'Dah KWAH-leh bee-NAH-ryoh PAR-teh eel PROHS-see-moh TREH-noh?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: 'Regional paper train tickets must be stamped in green/yellow machines before boarding.',
      },
      {
        id: 'it_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: 'Un tavolo per due, per favore. Accettate carte di credito o solo contanti?',
        pronunciation: 'Oon TAH-voh-loh pehr DOO-eh, pehr fah-VOH-reh.',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'A small "coperto" (cover charge per person) is standard on restaurant bills.',
      },
    ],
  },
  {
    langCode: 'ar',
    version: '1.2.0',
    regionLabel: 'Modern Standard Arabic · MENA',
    entries: [
      {
        id: 'ar_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: 'أحتاج إلى طبيب. من فضلك اتصل بالإسعاف.',
        pronunciation: 'Ahtaaj ilaa tabeeb. Min fadlak ittasil bil-is-aaf.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'Emergency numbers vary by country (e.g., 998/999 in UAE, 997 in Saudi Arabia, 123 in Egypt).',
      },
      {
        id: 'ar_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: 'لدي حساسية شديدة من الفول السوداني والمكسرات. هل يحتوي هذا الطبق على مكسرات؟',
        pronunciation: 'Ladayya hasaasiyya shadeeda min al-fool as-soodaani wal-mukassaraat.',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'Many desserts and rice dishes include pistachios, almonds, or pine nuts.',
      },
      {
        id: 'ar_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: 'من فضلك ساعدني. فقدت جواز سفري ومحفظتي.',
        pronunciation: 'Min fadlak saa-idni. Faqadtu jawaaz safari wa mihfazati.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'Tourist police desks are present at major airports and heritage centers.',
      },
      {
        id: 'ar_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: 'من أي رصيف ينطلق القطار التالي إلى المطار؟',
        pronunciation: 'Min ayyi raseef yantaliq al-qitaar at-taali ilaa al-mataar?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: '"Raseef" means platform; "Mataar" means airport.',
      },
      {
        id: 'ar_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: 'طاولة لشخصين من فضلك. هل تقبلون بطاقات الائتمان أم نقداً فقط؟',
        pronunciation: 'Taawila li-shakhsayn min fadlak. Hal taqbaloon bitaaqaat al-i-timaan?',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Greeting with "As-salaamu alaykum" is warmly welcomed everywhere.',
      },
    ],
  },
  {
    langCode: 'bn',
    version: '1.2.0',
    regionLabel: 'Bangladesh (Dhaka & Chittagong) · West Bengal (Kolkata)',
    entries: [
      {
        id: 'bn_med_1',
        category: 'medical',
        english: 'I need a doctor. Please call an ambulance.',
        translated: 'আমার একজন ডাক্তার দরকার। দয়া করে অ্যাম্বুলেন্স ডাকুন।',
        pronunciation: 'Aamar ekjon daktar dorkar. Doya kore ambulance dakun.',
        keywords: ['doctor', 'ambulance', 'hospital', 'medical', 'sick', 'help'],
        note: 'National emergency number is 999 in Bangladesh and 112 in India (West Bengal).',
      },
      {
        id: 'bn_med_2',
        category: 'medical',
        english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
        translated: 'আমার চিনাবাদাম ও বাদামে তীব্র অ্যালার্জি আছে। এই খাবারে কি বাদাম আছে?',
        pronunciation: 'Aamar chinabadam o badame tibro allergy ache. Ei khabare ki badam ache?',
        keywords: ['allergy', 'allergic', 'peanut', 'peanuts', 'nut', 'nuts', 'epipen'],
        note: 'Cashew and almond pastes are commonly used in rich curries and sweets (mishti).',
      },
      {
        id: 'bn_med_3',
        category: 'medical',
        english: 'Where is the nearest pharmacy? I need medicine for fever and pain.',
        translated: 'সবচেয়ে কাছের ফার্মেসি কোথায়? আমার জ্বর ও ব্যথার ওষুধ দরকার।',
        pronunciation: 'Shobcheye kacher pharmacy kothay? Aamar jor o byathar oshudh dorkar.',
        keywords: ['pharmacy', 'medicine', 'fever', 'pain', 'drugstore', 'chemist'],
        note: 'Ask for "pharmacy" or "oshudher dokan"; many major city pharmacies stay open late.',
      },
      {
        id: 'bn_emg_1',
        category: 'emergency',
        english: 'Please help me. I lost my passport and wallet.',
        translated: 'দয়া করে আমাকে সাহায্য করুন। আমার পাসপোর্ট আর মানিব্যাগ হারিয়ে গেছে।',
        pronunciation: 'Doya kore aamake shahajjo korun. Aamar passport aar moneybag hariye geche.',
        keywords: ['passport', 'wallet', 'lost', 'stolen', 'police', 'emergency', 'help'],
        note: 'File a General Diary (GD) at the nearest police station ("thana") for embassy replacement.',
      },
      {
        id: 'bn_emg_2',
        category: 'emergency',
        english: 'Please call the police. I need the nearest police station.',
        translated: 'দয়া করে পুলিশ ডাকুন। সবচেয়ে কাছের থানা কোথায়?',
        pronunciation: 'Doya kore police dakun. Shobcheye kacher thana kothay?',
        keywords: ['police', 'station', 'thana', 'danger', 'urgent', 'emergency'],
        note: '"Thana" is the everyday word for police station across Bangladesh and West Bengal.',
      },
      {
        id: 'bn_trn_1',
        category: 'transit',
        english: 'Which platform does the next express train to the airport depart from?',
        translated: 'বিমানবন্দরের পরবর্তী ট্রেনটি কোন প্ল্যাটফর্ম থেকে ছাড়বে?',
        pronunciation: 'Bimanbondorer poroborti train-ti kon platform theke charbe?',
        keywords: ['platform', 'train', 'airport', 'express', 'station', 'depart'],
        note: 'Keep both printed and digital tickets accessible for station gate checks.',
      },
      {
        id: 'bn_trn_2',
        category: 'transit',
        english: 'How much is the fare to the city center? Please use the meter.',
        translated: 'শহরের কেন্দ্রে যেতে ভাড়া কত? দয়া করে মিটার চালু করুন।',
        pronunciation: 'Shohorer kendre jete bhara koto? Doya kore meter chalu korun.',
        keywords: ['taxi', 'fare', 'price', 'cost', 'meter', 'rickshaw', 'ride', 'city'],
        note: 'Agree on the fare upfront for rickshaws or CNG auto-rickshaws before boarding.',
      },
      {
        id: 'bn_din_1',
        category: 'dining',
        english: 'A table for two, please. Do you accept credit cards or cash only?',
        translated: 'দুইজনের জন্য একটি টেবিল দিন। আপনারা কি কার্ড নেন, নাকি শুধু নগদ টাকা?',
        pronunciation: 'Duijoner jonno ekti table din. Aapnara ki card nen, naki shudhu nogod taka?',
        keywords: ['table', 'credit', 'card', 'cash', 'pay', 'restaurant', 'menu'],
        note: 'Small eateries and street stalls typically accept cash or local mobile wallets only.',
      },
      {
        id: 'bn_din_2',
        category: 'dining',
        english: 'Not too spicy, please. Could we also have bottled water?',
        translated: 'দয়া করে খুব বেশি ঝাল দেবেন না। আমাদের বোতলজাত পানি দেবেন?',
        pronunciation: 'Doya kore khub beshi jhal deben na. Aamader botoljato pani deben?',
        keywords: ['spicy', 'mild', 'water', 'bottled', 'food', 'order'],
        note: 'Say "kom jhal" for mild spice; "pani" (Bangladesh) or "jol" (West Bengal) means water.',
      },
      {
        id: 'bn_htl_1',
        category: 'hotel',
        english: 'I have a reservation under my name. Could I leave my luggage here?',
        translated: 'আমার নামে একটি বুকিং আছে। আমি কি এখানে আমার ব্যাগ রাখতে পারি?',
        pronunciation: 'Aamar naame ekti booking ache. Aami ki ekhane aamar bag rakhte pari?',
        keywords: ['hotel', 'reservation', 'booking', 'luggage', 'bag', 'check-in'],
        note: 'Keep your passport ready at check-in; foreign guest registration is standard.',
      },
    ],
  },
];

export function getOfflinePackByLang(langCode: string): OfflineLanguagePack | undefined {
  const normalized = langCode.trim().toLowerCase().split('-')[0];
  return OFFLINE_LANGUAGE_PACKS.find((pack) => pack.langCode === normalized);
}

export function calculatePackSizeKb(pack: OfflineLanguagePack): number {
  const serialized = JSON.stringify(pack);
  return Math.max(1, Math.round(new TextEncoder().encode(serialized).length / 1024));
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:()'"’“”؟。、！？।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  const normalized = normalizeForMatch(text);
  if (!normalized) return [];
  // Single digits stay: "table for 4" must never match "table for two".
  return normalized.split(' ').filter((w) => w.length >= 2 || /\d/.test(w));
}

/** Words that carry no meaning of their own when comparing a query with a saved phrase. */
const FILLER_WORDS = new Set(
  (
    'a an the i im me my we us our you your it its this that these those is am are was be been ' +
    'do does did can could would will may might should have has had need want get to for of in on ' +
    'at by and or with from please help hello hi thanks thank here there now just very some any'
  ).split(' '),
);

function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

function meaningfulWords(text: string): string[] {
  return tokenize(text)
    .filter((word) => !FILLER_WORDS.has(word))
    .map(stem);
}

function splitSentences(text: string): string[] {
  return text
    .split(/[.!?。！？؟।]+/)
    .map(normalizeForMatch)
    .filter(Boolean);
}

const NEGATION_TOKENS = new Set([
  'no',
  'not',
  'never',
  'without',
  'none',
  'dont',
  "don't",
  'doesnt',
  "doesn't",
  'didnt',
  "didn't",
  'isnt',
  "isn't",
  'arent',
  "aren't",
  'cant',
  "can't",
  'cannot',
  'wont',
  "won't",
  'neither',
  'nor',
  'nunca',
  'sin',
  'pas',
  'jamais',
  'sans',
  'nicht',
  'kein',
  'keine',
  'nie',
  'না',
  'নেই',
  'নয়',
  'নই',
  'নি',
  'لا',
  'ليس',
  'بدون',
]);

const CJK_NEGATION_PATTERN = /(ない|ません|不要|不|没|無|无)/;

function hasNegation(text: string): boolean {
  const normalized = normalizeForMatch(text);
  if (!normalized) return false;
  if (CJK_NEGATION_PATTERN.test(normalized)) return true;
  const words = normalized.split(' ');
  return words.some((w) => NEGATION_TOKENS.has(w));
}

function hasPolarityMismatch(queryText: string, candidateText: string): boolean {
  return hasNegation(queryText) !== hasNegation(candidateText);
}

function scoreEntryMatch(queryText: string, candidateText: string, keywords: string[]): number {
  const qNorm = normalizeForMatch(queryText);
  const cNorm = normalizeForMatch(candidateText);
  if (!qNorm) return 0;
  if (qNorm === cNorm) return 1;

  // Safety guard: never match a negated query to a positive phrasebook entry (or vice versa)
  if (hasPolarityMismatch(qNorm, cNorm)) return 0;

  // The query is one complete sentence of a longer saved phrase. This is also the only partial
  // match allowed for Japanese, Chinese and Thai, which do not put spaces between words.
  if (splitSentences(candidateText).includes(qNorm)) return 0.95;

  // Every meaningful word must be covered by the saved phrase. Partial overlap is not enough:
  // "severe shellfish allergy" shares most of its words with "severe peanut allergy", and
  // "I lost my child" with "I lost my passport".
  const queryWords = new Set(meaningfulWords(qNorm));
  if (queryWords.size === 0) return 0;
  const candidateWords = new Set(meaningfulWords(cNorm));
  const vocabulary = new Set([...candidateWords, ...keywords.flatMap(meaningfulWords)]);
  for (const word of queryWords) {
    if (!vocabulary.has(word)) return 0;
  }

  // Rank by how much of the saved phrase the query asked for.
  let covered = 0;
  for (const word of candidateWords) {
    if (queryWords.has(word)) covered += 1;
  }
  return 0.6 + 0.3 * (covered / Math.max(1, candidateWords.size));
}

export function translateOffline(params: {
  text: string;
  sourceLang: string;
  targetLang: string;
  downloadedCodes: string[];
}): OfflineTranslationMatch | null {
  const clean = params.text.trim();
  if (!clean) return null;

  const src = params.sourceLang.trim().toLowerCase().split('-')[0];
  const tgt = params.targetLang.trim().toLowerCase().split('-')[0];
  const downloadedSet = new Set(params.downloadedCodes.map((c) => c.toLowerCase()));

  if (src === tgt) {
    return {
      translatedText: clean,
      pronunciation: '',
      matchedSource: clean,
      isExact: true,
      category: 'transit',
      note: 'Source and target language are identical.',
      confidence: 1,
      usedPackCodes: [],
    };
  }

  // Case 1: English -> Downloaded target pack
  if (src === 'en' && downloadedSet.has(tgt)) {
    const pack = getOfflinePackByLang(tgt);
    if (!pack) return null;
    let best: { entry: OfflinePhraseEntry; score: number } | null = null;
    for (const entry of pack.entries) {
      const score = scoreEntryMatch(clean, entry.english, entry.keywords);
      if (score > 0 && (!best || score > best.score)) {
        best = { entry, score };
      }
    }
    if (!best) return null;
    return {
      translatedText: best.entry.translated,
      pronunciation: best.entry.pronunciation,
      matchedSource: best.entry.english,
      isExact: best.score === 1,
      category: best.entry.category,
      note: best.entry.note,
      confidence: Number(best.score.toFixed(2)),
      usedPackCodes: [tgt],
    };
  }

  // Case 2: Downloaded source pack -> English
  if (tgt === 'en' && downloadedSet.has(src)) {
    const pack = getOfflinePackByLang(src);
    if (!pack) return null;
    let best: { entry: OfflinePhraseEntry; score: number } | null = null;
    for (const entry of pack.entries) {
      const sTranslated = scoreEntryMatch(clean, entry.translated, []);
      const sPron = scoreEntryMatch(clean, entry.pronunciation, []);
      const score = Math.max(sTranslated, sPron);
      if (score > 0 && (!best || score > best.score)) {
        best = { entry, score };
      }
    }
    if (!best) return null;
    return {
      translatedText: best.entry.english,
      pronunciation: '',
      matchedSource: best.entry.translated,
      isExact: best.score === 1,
      category: best.entry.category,
      note: best.entry.note,
      confidence: Number(best.score.toFixed(2)),
      usedPackCodes: [src],
    };
  }

  // Case 3: Pivot Lang A -> English -> Lang B when both packs are downloaded
  if (downloadedSet.has(src) && downloadedSet.has(tgt)) {
    const srcPack = getOfflinePackByLang(src);
    const tgtPack = getOfflinePackByLang(tgt);
    if (!srcPack || !tgtPack) return null;
    let bestSrc: { entry: OfflinePhraseEntry; score: number } | null = null;
    for (const entry of srcPack.entries) {
      const score = Math.max(
        scoreEntryMatch(clean, entry.translated, []),
        scoreEntryMatch(clean, entry.pronunciation, []),
      );
      if (score > 0 && (!bestSrc || score > bestSrc.score)) {
        bestSrc = { entry, score };
      }
    }
    if (!bestSrc) return null;
    const pivotMatch = tgtPack.entries.find((e) => e.english === bestSrc!.entry.english);
    if (!pivotMatch) return null;
    return {
      translatedText: pivotMatch.translated,
      pronunciation: pivotMatch.pronunciation,
      matchedSource: bestSrc.entry.translated,
      isExact: bestSrc.score === 1,
      category: pivotMatch.category,
      note: pivotMatch.note,
      confidence: Number(bestSrc.score.toFixed(2)),
      usedPackCodes: [src, tgt],
    };
  }

  return null;
}

export function getDownloadedPackEntries(
  downloadedCodes: string[],
  category: OfflinePackCategory | 'all',
  searchQuery: string,
): Array<OfflinePhraseEntry & { langCode: string; langName: string; nativeName: string }> {
  const downloadedSet = new Set(downloadedCodes.map((c) => c.toLowerCase()));
  const q = searchQuery.trim().toLowerCase();
  const rows: Array<OfflinePhraseEntry & { langCode: string; langName: string; nativeName: string }> =
    [];

  for (const pack of OFFLINE_LANGUAGE_PACKS) {
    if (!downloadedSet.has(pack.langCode)) continue;
    const info = getLanguageByCode(pack.langCode);
    for (const entry of pack.entries) {
      if (category !== 'all' && entry.category !== category) continue;
      if (
        q &&
        !entry.english.toLowerCase().includes(q) &&
        !entry.translated.toLowerCase().includes(q) &&
        !entry.pronunciation.toLowerCase().includes(q) &&
        !entry.keywords.some((k) => k.toLowerCase().includes(q))
      ) {
        continue;
      }
      rows.push({
        ...entry,
        langCode: pack.langCode,
        langName: info.name,
        nativeName: info.nativeName,
      });
    }
  }
  return rows;
}

/**
 * Pure deterministic waveform generator for the animated sound wave visualizer.
 * Returns normalized heights in [0.18, 1.0] for each bar.
 */
export function generateWaveBarHeights(
  level: number,
  barCount = 12,
  phase = 0,
): number[] {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
  const count = Math.max(3, Math.min(32, Math.floor(barCount)));
  const bars: number[] = [];
  const center = (count - 1) / 2;

  for (let i = 0; i < count; i += 1) {
    const distFromCenter = Math.abs(i - center) / Math.max(1, center);
    const envelope = 1 - distFromCenter * 0.45;
    const wave = 0.5 + 0.5 * Math.sin(phase + i * 0.72);
    const dynamicHeight = 0.18 + clamped * envelope * (0.45 + 0.55 * wave) * 0.82;
    bars.push(Number(Math.min(1, Math.max(0.18, dynamicHeight)).toFixed(3)));
  }
  return bars;
}

export interface DynamicQuickPhrase {
  id: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  pronunciation?: string;
  culturalNote: string;
}

/**
 * Generates up to 6 one-tap everyday bilingual phrases dynamically synced to the active
 * Language A <-> Language B pair using curated offline packs (directly or via English pivot).
 */
export function getQuickPhrasesForPair(
  sourceLang: string,
  targetLang: string,
  maxItems = 6,
): DynamicQuickPhrase[] {
  const src = sourceLang.trim().toLowerCase().split('-')[0];
  const tgt = targetLang.trim().toLowerCase().split('-')[0];

  const srcPack = src === 'en' ? null : getOfflinePackByLang(src);
  const tgtPack = tgt === 'en' ? null : getOfflinePackByLang(tgt);

  const pickOrder = ['dining', 'transit', 'hotel', 'medical', 'emergency'] as const;
  const pickEntries = (entries: OfflinePhraseEntry[]) => {
    const selected: OfflinePhraseEntry[] = [];
    for (const cat of pickOrder) {
      const first = entries.find((e) => e.category === cat && !selected.includes(e));
      if (first) selected.push(first);
    }
    for (const entry of entries) {
      if (selected.length >= maxItems) break;
      if (!selected.includes(entry)) selected.push(entry);
    }
    return selected.slice(0, maxItems);
  };

  // Case 1: English -> Target pack
  if (src === 'en' && tgtPack) {
    return pickEntries(tgtPack.entries).map((entry) => ({
      id: `dyn_${src}_${tgt}_${entry.id}`,
      sourceLang: 'en',
      targetLang: tgt,
      sourceText: entry.english,
      translatedText: entry.translated,
      pronunciation: entry.pronunciation || undefined,
      culturalNote: entry.note,
    }));
  }

  // Case 2: Source pack -> English (e.g. Bengali -> English)
  if (tgt === 'en' && srcPack) {
    return pickEntries(srcPack.entries).map((entry) => ({
      id: `dyn_${src}_${tgt}_${entry.id}`,
      sourceLang: src,
      targetLang: 'en',
      sourceText: entry.translated,
      translatedText: entry.english,
      culturalNote: entry.note,
    }));
  }

  // Case 3: Both non-English packs available (e.g. Bengali -> Arabic, Bengali -> Japanese, Bengali -> Chinese)
  if (srcPack && tgtPack) {
    const paired: DynamicQuickPhrase[] = [];
    for (const srcEntry of pickEntries(srcPack.entries)) {
      const tgtEntry = tgtPack.entries.find((e) => e.english === srcEntry.english);
      if (!tgtEntry) continue;
      paired.push({
        id: `dyn_${src}_${tgt}_${srcEntry.id}`,
        sourceLang: src,
        targetLang: tgt,
        sourceText: srcEntry.translated,
        translatedText: tgtEntry.translated,
        pronunciation: tgtEntry.pronunciation || undefined,
        culturalNote: tgtEntry.note,
      });
    }
    if (paired.length > 0) return paired.slice(0, maxItems);
  }

  // Fallback: greeting pair from TRAVEL_LANGUAGES metadata
  const langA = getLanguageByCode(src);
  const langB = getLanguageByCode(tgt);
  return [
    {
      id: `dyn_greet_${src}_${tgt}`,
      sourceLang: src,
      targetLang: tgt,
      sourceText: langA.sampleGreeting,
      translatedText: langB.sampleGreeting,
      culturalNote: `${langA.name} ↔ ${langB.name} everyday greeting`,
    },
  ];
}
