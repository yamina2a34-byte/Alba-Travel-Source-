
        const STORAGE_KEY = 'alba_travel_v6_state';
        // Configuration publique Supabase : la sécurité repose sur les politiques RLS.
        const SUPABASE_URL = 'https://ziqbklqpsrsxbqvzynil.supabase.co';
        const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InppcWJrbHFwc3JzeGJxdnp5bmlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1OTE5NTIsImV4cCI6MjExMDE2Nzk1Mn0.ODNBckkvVx8dZADI7RHO1ljx3m55dfm8X99yFbLpDBE';
        if (!window.lucide) window.lucide = { createIcons() {} };
        const unavailableCloud = () => Promise.reject(new Error('Service cloud indisponible'));
        const offlineCloud = new Proxy({}, { get: () => unavailableCloud });
        const supabaseClient = window.supabase?.createClient ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        }) : { auth: offlineCloud, from: () => { throw new Error('Service cloud indisponible'); }, rpc: unavailableCloud, removeChannel: unavailableCloud };
        let albaUserId = null;
        let syncQueue = Promise.resolve();
        let syncTimer = null;
        let cloudRetryTimer = null;
        let cloudRetryDelay = 1500;
        let isHydrating = false;
        let lastSyncError = '';
        let knownCloudTripIds = new Set();
        let tripRealtimeChannel = null;
        let isApplyingRemoteTrip = false;
        const SAMPLE_QR_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="#18181B"><rect width="200" height="200" fill="#FFFFFF"/><path d="M20,20 h50 v50 h-50 z M30,30 v30 h30 v-30 z M40,40 h10 v10 h-10 z M130,20 h50 v50 h-50 z M140,30 v30 h30 v-30 z M150,40 h10 v10 h-10 z M20,130 h50 v50 h-50 z M30,140 v30 h30 v-30 z M40,150 h10 v10 h-10 z M85,25 h15 v15 h-15 z M105,45 h15 v15 h-15 z M85,70 h30 v15 h-30 z M25,85 h15 v30 h-15 z M55,95 h20 v15 h-20 z M95,100 h25 v25 h-25 z M135,85 h20 v15 h-20 z M165,95 h15 v30 h-15 z M85,140 h15 v40 h-15 z M115,135 h25 v15 h-25 z M150,145 h30 v35 h-30 z"/></svg>`);

        const PLACE_CATEGORIES = [
            'Café', 'Restaurant', 'Glacier', 'Fast Food', 'Bar',
            'Hôtel', 'Lieu à visiter', 'Drone', 'Spot photo',
            'Sunset View', 'Activités', 'Plage', 'Beach club'
        ];

        const EXPENSE_CATEGORIES = [
            'Gastronomie', 'Transport', 'Hébergement', 'Vols',
            'Location de voiture', 'Essence', 'Courses', 'Shopping',
            'Activités', 'Tourisme', 'Boissons', 'Autre'
        ];

        // Base locale d'aéroports courants (codes IATA) : fonctionne sans service externe.
        const AIRPORTS_DB = {
            'AMS':'Amsterdam Schiphol','MCT':'Muscat International','ORY':'Paris-Orly','CDG':'Paris-Charles-de-Gaulle',
            'RAK':'Marrakech-Ménara','CMN':'Casablanca Mohammed V','OUD':'Oujda Angads','NDR':'Nador El Aroui',
            'FSC':'Figari Sud-Corse','BIA':'Bastia Poretta','MRS':'Marseille Provence','NCE':'Nice Côte d’Azur',
            'ALG':'Alger Houari Boumédiène','ORN':'Oran Ahmed Ben Bella','CZL':'Constantine Mohamed Boudiaf',
            'DXB':'Dubai International','DOH':'Doha Hamad','IST':'Istanbul Airport','JMK':'Mykonos','JTR':'Santorin','ATH':'Athènes',
            'LHR':'Londres Heathrow','LGW':'Londres Gatwick','STN':'Londres Stansted','LTN':'Londres Luton',
            'MAN':'Manchester','EDI':'Édimbourg','DUB':'Dublin','SNN':'Shannon','BRU':'Bruxelles','CRL':'Bruxelles-Charleroi',
            'FRA':'Francfort','MUC':'Munich','BER':'Berlin Brandenburg','HAM':'Hambourg','DUS':'Düsseldorf',
            'ZRH':'Zurich','GVA':'Genève','BSL':'Bâle-Mulhouse','VIE':'Vienne','PRG':'Prague','BUD':'Budapest',
            'WAW':'Varsovie Chopin','KRK':'Cracovie','CPH':'Copenhague','ARN':'Stockholm Arlanda','OSL':'Oslo Gardermoen',
            'HEL':'Helsinki','RIX':'Riga','TLL':'Tallinn','VNO':'Vilnius','LIS':'Lisbonne','OPO':'Porto',
            'MAD':'Madrid-Barajas','BCN':'Barcelone-El Prat','AGP':'Malaga','ALC':'Alicante','VLC':'Valence',
            'SVQ':'Séville','PMI':'Palma de Majorque','IBZ':'Ibiza','FCO':'Rome-Fiumicino','CIA':'Rome-Ciampino',
            'MXP':'Milan-Malpensa','LIN':'Milan-Linate','BGY':'Milan-Bergame','VCE':'Venise Marco Polo',
            'NAP':'Naples','BLQ':'Bologne','FLR':'Florence','PSA':'Pise','CTA':'Catane','PMO':'Palerme',
            'LUX':'Luxembourg','LJU':'Ljubljana','ZAG':'Zagreb','SPU':'Split','DBV':'Dubrovnik','BEG':'Belgrade',
            'SKG':'Thessalonique','HER':'Héraklion','RHO':'Rhodes','LCA':'Larnaca','PFO':'Paphos',
            'TUN':'Tunis-Carthage','DJE':'Djerba','SFA':'Sfax','CAI':'Le Caire','HRG':'Hurghada',
            'JED':'Djeddah','RUH':'Riyad','AMM':'Amman Queen Alia','AQJ':'Aqaba','TLV':'Tel Aviv',
            'BKK':'Bangkok Suvarnabhumi','HKT':'Phuket','KUL':'Kuala Lumpur','SIN':'Singapour Changi',
            'CGK':'Jakarta Soekarno-Hatta','DPS':'Bali Denpasar','CMB':'Colombo','DEL':'New Delhi','BOM':'Mumbai',
            'NRT':'Tokyo Narita','HND':'Tokyo Haneda','KIX':'Osaka Kansai','ICN':'Séoul Incheon',
            'JFK':'New York JFK','EWR':'Newark','LAX':'Los Angeles','SFO':'San Francisco','YUL':'Montréal-Trudeau',
            'YYZ':'Toronto Pearson','GRU':'São Paulo Guarulhos','MEX':'Mexico City','DSS':'Dakar','ABJ':'Abidjan'
        };

        const KNOWN_FLIGHTS = {
            'WY172': { airline: 'Oman Air', depIata: 'AMS', depCity: 'Amsterdam Schiphol', depTime: '20:00', arrIata: 'MCT', arrCity: 'Muscat International', arrTime: '05:55', terminal: '3', gate: 'G4', seat: '14A', baggage: '1 Cabine 10kg + 1 Soute 23kg' },
            'WY171': { airline: 'Oman Air', depIata: 'MCT', depCity: 'Muscat International', depTime: '13:55', arrIata: 'AMS', arrCity: 'Amsterdam Schiphol', arrTime: '18:35', terminal: '1', gate: 'A12', seat: '14A', baggage: '1 Cabine 10kg + 1 Soute 23kg' },
            'TO3412': { airline: 'Transavia France', depIata: 'ORY', depCity: 'Paris Orly', depTime: '10:30', arrIata: 'RAK', arrCity: 'Marrakech-Ménara', arrTime: '13:50', terminal: 'Orly 3', gate: 'C18', seat: '8F', baggage: 'Cabine 10kg' },
            'TO3413': { airline: 'Transavia France', depIata: 'RAK', depCity: 'Marrakech-Ménara', depTime: '14:40', arrIata: 'ORY', arrCity: 'Paris Orly', arrTime: '18:05', terminal: '1', gate: 'B04', seat: '8F', baggage: 'Cabine 10kg' },
            'AH1001': { airline: 'Air Algérie', depIata: 'ORY', depCity: 'Paris Orly', depTime: '13:00', arrIata: 'ALG', arrCity: 'Alger Houari Boumédiène', arrTime: '14:15', terminal: 'Orly 4', gate: 'F21', seat: '12C', baggage: 'Cabine 10kg + Soute 23kg' },
            'XK772': { airline: 'Air Corsica', depIata: 'FSC', depCity: 'Figari Sud-Corse', depTime: '08:15', arrIata: 'MRS', arrCity: 'Marseille Provence', arrTime: '09:15', terminal: '1', gate: 'A2', seat: '5A', baggage: 'Cabine 12kg' }
        };

        const AIRLINE_PREFIXES = {
            'V7': 'Volotea', 'AH': 'Air Algérie', 'AT': 'Royal Air Maroc', '3O': 'Air Arabia Maroc',
            '5O': 'ASL Airlines France', 'TO': 'Transavia France', 'HV': 'Transavia Netherlands',
            'AF': 'Air France', 'XK': 'Air Corsica', 'U2': 'easyJet', 'FR': 'Ryanair', 'W6': 'Wizz Air',
            'LS': 'Jet2', 'TB': 'TUI fly Belgium', 'SN': 'Brussels Airlines', 'IB': 'Iberia',
            'VY': 'Vueling', 'TP': 'TAP Air Portugal', 'BA': 'British Airways', 'LH': 'Lufthansa',
            'LX': 'SWISS', 'OS': 'Austrian Airlines', 'KL': 'KLM', 'AZ': 'ITA Airways',
            'A3': 'Aegean Airlines', 'TK': 'Turkish Airlines', 'PC': 'Pegasus Airlines',
            'QR': 'Qatar Airways', 'EK': 'Emirates', 'EY': 'Etihad Airways', 'FZ': 'flydubai',
            'G9': 'Air Arabia', 'WY': 'Oman Air', 'SV': 'Saudia', 'RJ': 'Royal Jordanian',
            'GF': 'Gulf Air', 'MS': 'Egyptair', 'ET': 'Ethiopian Airlines',
            'AA': 'American Airlines', 'DL': 'Delta Air Lines', 'UA': 'United Airlines',
            'AC': 'Air Canada', 'DY': 'Norwegian', 'SK': 'Scandinavian Airlines', 'AY': 'Finnair',
            'LO': 'LOT Polish Airlines', 'JU': 'Air Serbia', 'B6': 'JetBlue', 'F9': 'Frontier Airlines'
        };

        const CITY_COORDS = {
            'muscat': [23.5880, 58.3829], 'mascate': [23.5880, 58.3829], 'wadi shab': [22.8394, 59.2439],
            'wahiba': [22.4200, 58.7800], 'nizwa': [22.9333, 57.5333], 'chedi': [23.5975, 58.3742],
            'mutrah': [23.6215, 58.5635], 'mosquée': [23.5839, 58.3886], 'marrakech': [31.6295, -7.9811],
            'agafay': [31.4647, -8.1511], 'imlil': [31.1372, -7.9197], 'alger': [36.7538, 3.0588],
            'oran': [35.6971, -0.6308], 'mykonos': [37.4467, 25.3289], 'positano': [40.6281, 14.4850],
            'paris': [48.8566, 2.3522]
        };

        const defaultTemplates = [
            {
                id: 'tpl-1',
                name: 'Kit Cabine 10 kg + Drone',
                items: [
                    { category: 'Tech & Drone', name: 'DJI Mini 4 Pro + Fly More', weight: 1.15 },
                    { category: 'Tech & Drone', name: 'Radiocommande DJI RC 2', weight: 0.42 },
                    { category: 'Tech & Drone', name: '3 Batteries LiPo (Sac ignifugé)', weight: 0.35 },
                    { category: 'Tech & Drone', name: 'SSD Externe 1 To + Câbles USB-C', weight: 0.18 },
                    { category: 'Essentiels & Papiers', name: 'Passeport + Pochette documents', weight: 0.15 },
                    { category: 'Tenues & Soins', name: 'Tenues légères (Compression)', weight: 3.80 },
                    { category: 'Tenues & Soins', name: 'Trousse toilette 100ml', weight: 1.10 }
                ]
            },
            {
                id: 'tpl-2',
                name: 'Week-end Express (Sac à dos)',
                items: [
                    { category: 'Essentiels & Papiers', name: 'Carte d’identité + Carte bancaire', weight: 0.10 },
                    { category: 'Tech & Drone', name: 'iPhone + Batterie externe 10k', weight: 0.45 },
                    { category: 'Tenues & Soins', name: '2 tenues de rechange', weight: 1.80 }
                ]
            }
        ];

        const initialTrips = [
            {
                id: 'starter-sahara',
                title: 'Sur les pistes du Sahara',
                destination: 'Algérie • Djanet, Tassili n’Ajjer & désert',
                countdown: 'Planifié',
                duration: 8,
                status: 'active',
                currency: 'DZD',
                rate: 147,
                totalBudget: 1200,
                companions: [],
                overviewOrder: ['flights', 'rentals', 'todos'],
                overviewNotes: '',
                itineraryNotes: 'Prévoir les temps de trajet dans le désert et vérifier les conditions locales avant le départ.',
                bagageNotes: '',
                budgetNotes: '',
                tabChecklists: {
                    itinerary: [{ id: 1, text: 'Repérer les étapes et les temps de trajet', done: false }],
                    bagage: [{ id: 2, text: 'Préparer une protection solaire et des vêtements adaptés', done: false }],
                    budget: [{ id: 3, text: 'Estimer le budget transport et hébergement', done: false }]
                },
                flights: [],
                rentals: [],
                todos: [
                    { id: 1, type: 'todo', text: 'Comparer les vols vers Djanet', done: false },
                    { id: 2, type: 'todo', text: 'Se renseigner sur les excursions dans le Tassili', done: false },
                    { id: 3, type: 'todo', text: 'Préparer les documents de voyage', done: false }
                ],
                inspirations: [
                    { id: 1, url: '', platform: 'ALBA', title: 'Tassili n’Ajjer', address: 'Djanet, Algérie', category: 'Lieu à visiter', booked: false, status: 'unorganized', assignedDay: null, image: null },
                    { id: 2, url: '', platform: 'ALBA', title: 'Dunes du Sahara', address: 'Sahara algérien', category: 'Spot photo', booked: false, status: 'unorganized', assignedDay: null, image: null }
                ],
                daysMeta: {
                    1: { title: 'Jour 1 • Arrivée', date: 'Jour 1' },
                    2: { title: 'Jour 2 • Découverte du désert', date: 'Jour 2' },
                    3: { title: 'Jour 3 • Tassili n’Ajjer', date: 'Jour 3' }
                },
                itinerary: {
                    1: [],
                    2: [{ id: 201, time: '', title: 'Découverte des paysages du Sahara', address: 'Djanet, Algérie', transit: '', booked: false, tag: 'Lieu à visiter' }],
                    3: [{ id: 301, time: '', title: 'Explorer le Tassili n’Ajjer', address: 'Parc culturel du Tassili n’Ajjer, Algérie', transit: '', booked: false, tag: 'Lieu à visiter' }]
                },
                luggages: [{ id: 'bag-default', name: 'Valise cabine', emptyWeight: 2.2, maxWeight: 10 }],
                gearList: [],
                settlements: [],
                expenses: []
            },
            {
                id: 'starter-dubai',
                title: 'Dubaï, entre ville & désert',
                destination: 'Émirats arabes unis • Dubaï',
                countdown: 'Brouillon',
                duration: 5,
                status: 'draft',
                currency: 'AED',
                rate: 4,
                totalBudget: 1000,
                companions: [],
                overviewOrder: ['flights', 'rentals', 'todos'],
                overviewNotes: '',
                itineraryNotes: '',
                bagageNotes: '',
                budgetNotes: '',
                tabChecklists: { itinerary: [], bagage: [], budget: [] },
                flights: [],
                rentals: [],
                todos: [
                    { id: 1, type: 'todo', text: 'Comparer les vols pour Dubaï', done: false },
                    { id: 2, type: 'todo', text: 'Choisir un quartier où séjourner', done: false },
                    { id: 3, type: 'todo', text: 'Enregistrer les lieux à découvrir', done: false }
                ],
                inspirations: [
                    { id: 1, url: '', platform: 'ALBA', title: 'Burj Khalifa', address: 'Downtown Dubai, Émirats arabes unis', category: 'Lieu à visiter', booked: false, status: 'unorganized', assignedDay: null, image: null },
                    { id: 2, url: '', platform: 'ALBA', title: 'Désert de Dubaï', address: 'Dubaï, Émirats arabes unis', category: 'Spot photo', booked: false, status: 'unorganized', assignedDay: null, image: null }
                ],
                daysMeta: { 1: { title: 'Jour 1 • Arrivée', date: 'Jour 1' } },
                itinerary: { 1: [] },
                luggages: [{ id: 'bag-default', name: 'Valise cabine', emptyWeight: 2.2, maxWeight: 10 }],
                gearList: [],
                settlements: [],
                expenses: []
            }
        ];

        // --- STATE ---
        let localStateReadError = false;
        let state = loadState();
        let expandedStore=false, db29, pendingWrite=Promise.resolve(true), ready29=false;
        function vault29(encoded){
            return new Promise((resolve,reject)=>{
                if(!db29)return reject(new Error('Stockage étendu indisponible'));
                const tx=db29.transaction('snapshots',encoded===undefined?'readonly':'readwrite');
                const store=tx.objectStore('snapshots');
                const request=encoded===undefined?store.get(STORAGE_KEY):store.put(encoded,STORAGE_KEY);
                tx.oncomplete=()=>resolve(request.result);
                tx.onabort=()=>reject(tx.error||Error('Stockage saturé'));
            });
        }
        async function start29(){
            try{
                db29=await new Promise((resolve,reject)=>{
                    const r=indexedDB.open('alba-travel-local-v29',1);
                    r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');
                    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
                });
                const saved=await vault29();
                if(saved===undefined&&localStorage.getItem('alba_extended_v29'))throw Error('Copie étendue non disponible');
                if(saved!==undefined){
                    expandedStore=true;
                    const parsed=JSON.parse(saved);
                    if(!Array.isArray(parsed.trips))throw Error('Copie illisible');
                    state=parsed;localStateReadError=false;
                }
            }catch(err){
                if(expandedStore||localStorage.getItem('alba_extended_v29')){localStateReadError=true;showToast('Sauvegarde étendue inaccessible. Relance ALBA.');}
                console.warn('Stockage étendu',err);
            }
            ready29=true;
        }
        function write29(encoded){
            if(!expandedStore){
                try{localStorage.setItem(STORAGE_KEY,encoded);pendingWrite=Promise.resolve(true);return true;}
                catch(err){if(!db29)throw err;expandedStore=true;}
            }
            pendingWrite=vault29(encoded).then(()=>{
                try{localStorage.setItem('alba_extended_v29','1')}catch(_){}
                return true;
            }).catch(err=>{console.warn('ALBA stockage',err);showToast('Écriture impossible. Exporte une sauvegarde avant de quitter.');return false;});
            return true;
        }
        let activeTripId = null;
        let isEurFirst = true;
        let inspoBookedFlag = false;
        let pendingPhotoDataUrl = null;
        let pendingFlightDocUrl = null;
        let editingFlightId = null;
        let editingRentalId = null;
        let editingReservationId = null;
        let editingInspoId = null;
        let editingTransitStepId = null;
        let inspoFilter = 'all';
        let activeCategoryPill = 'ALL';
        let activeAssignInspoId = null;
        let selectedDay = 1;
        let expCurrency = 'EUR';
        let budgetChartMode = 'category';
        let expenseCategoryFilter = null;
        let selectedExpenseParticipants = null;
        let leafletMap = null;
        let leafletLayerGroup = null;
        let currentThemePreference = localStorage.getItem('alba_theme_preference') || 'system';
        // Le cloud est le choix par défaut pour toute nouvelle installation ; un choix explicite reste mémorisé.
        let storageMode = localStorage.getItem('alba_storage_mode') || 'hybrid';

        function applyTheme() {
            const frame = document.getElementById('iphone-frame');
            const dark = currentThemePreference === 'dark' || (currentThemePreference === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
            frame.classList.toggle('theme-dark', dark);
            document.body.classList.toggle('alba-dark-outer', dark);
            document.querySelectorAll('[data-theme-choice]').forEach(btn => {
                const active = btn.dataset.themeChoice === currentThemePreference;
                btn.classList.toggle('ring-2', active); btn.classList.toggle('ring-sand', active); btn.classList.toggle('bg-sandLight', active);
            });
            const meta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
            if (meta) meta.content = dark ? 'black-translucent' : 'default';
            const themeColor=document.querySelector('meta[name="theme-color"]');if(themeColor)themeColor.content=dark?'#131312':'#F5E6D3';
        }
        function setTheme(mode) {
            if (!['light','dark','system'].includes(mode)) return;
            currentThemePreference = mode; localStorage.setItem('alba_theme_preference', mode); applyTheme();
        }
        function openPreferencesModal() {
            applyTheme(); refreshStoragePreferenceUI(); document.getElementById('v29-storage').textContent=(expandedStore?'Stockage étendu':'Sur cet appareil')+' · '+(new Blob([JSON.stringify(state)]).size/1048576).toLocaleString('fr-FR',{maximumFractionDigits:2})+' Mo'+(getTrip()&&isProtectedLocalTrip(getTrip())?' · Ce voyage est conservé uniquement sur cet appareil.':''); document.getElementById('preferences-modal').classList.remove('hidden'); lucide.createIcons();
        }
        async function openAccountModal() {
            document.getElementById('account-modal').classList.remove('hidden');
            document.getElementById('account-status-label').textContent='Vérification du compte…';
            let user = null;
            try {
                const { data, error } = await supabaseClient.auth.getUser();
                if (error) throw error;
                user = data.user;
            } catch (error) {
                setAccountMessage(error.message || 'Impossible de vérifier la session. Vérifie ta connexion puis réessaie.');
                document.getElementById('account-modal').classList.remove('hidden');
                return;
            }
            const hasEmail = !!user?.email;
            const isRegistered = !!(hasEmail && !user.is_anonymous);
            const hasPendingEmail = !!(hasEmail && user.is_anonymous);
            const isEmailConfirmed = !!user?.email_confirmed_at;
            const hasAccountFlow = isRegistered || hasPendingEmail;
            const current = document.getElementById('account-current');
            const form = document.getElementById('account-form');
            const passwordSetup = document.getElementById('account-password-setup');
            const signout = document.getElementById('account-signout');
            current.classList.toggle('hidden', !hasAccountFlow);
            form.classList.toggle('hidden', hasAccountFlow);
            passwordSetup.classList.toggle('hidden', !isRegistered || !isEmailConfirmed);
            signout.classList.toggle('hidden', !isRegistered);
            current.textContent = isRegistered && isEmailConfirmed
                ? 'Connecté avec ' + user.email + ' · Tes voyages sont liés à ce compte.'
                : hasPendingEmail || (isRegistered && !isEmailConfirmed)
                    ? 'Adresse en attente de confirmation : ' + user.email + '. Ouvre le lien reçu par e-mail sur cet appareil, puis reviens ici pour définir ton mot de passe.'
                    : 'Tu utilises actuellement ALBA en mode invité. Crée ton compte pour conserver tes voyages et les retrouver sur un autre appareil.';
            const statusLabel = document.getElementById('account-status-label');
            if (statusLabel) statusLabel.textContent = isRegistered && isEmailConfirmed ? 'Compte personnel connecté' : hasPendingEmail ? 'Confirmation de l’e-mail en attente' : 'Mode invité · compte non créé';
            const details = document.getElementById('account-details');
            if (details) {
                const safe = value => String(value || '—').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
                const tripCount = (state.trips || []).filter(t => !t.deletedAt).length;
                const created = user?.created_at ? new Date(user.created_at).toLocaleDateString('fr-FR') : 'Session actuelle';
                const rows = [['Adresse e-mail', user?.email || 'Aucune · mode invité'], ['Type de compte', isRegistered ? 'Compte ALBA' : 'Invité'], ['Voyages sur cet appareil', String(tripCount)], ['Sauvegarde', storageMode === 'hybrid' ? 'Cloud + appareil' : 'Appareil uniquement'], ['Compte créé le', created]];
                details.innerHTML = rows.map(([label,value]) => '<div class="flex items-start justify-between gap-3 border-t border-borderSubtle pt-2"><span class="text-muted">'+label+'</span><strong class="text-ink text-right font-semibold">'+safe(value)+'</strong></div>').join('');
            }
            const summary = document.getElementById('account-summary');
            if (summary) summary.textContent = isRegistered && isEmailConfirmed ? 'Compte connecté · voyages synchronisés' : hasAccountFlow ? 'Confirmation de l’e-mail en attente' : 'Créer un compte pour retrouver tes voyages partout';
            document.getElementById('account-email').value = user?.email || '';
            document.getElementById('account-password').value = '';
            document.getElementById('account-new-password').value = '';
            document.getElementById('account-message').textContent = '';
            document.getElementById('account-modal').classList.remove('hidden');
            lucide.createIcons();
        }
        function setAccountMessage(message) {
            const el = document.getElementById('account-message');
            if (el) el.textContent = message;
        }
        function explainAccountError(error) {
            const message = String(error?.message || 'Une erreur inconnue est survenue.');
            const code = String(error?.code || '');
            if (/manual.*link|link.*disabled/i.test(message + ' ' + code)) {
                return 'La liaison des comptes invités n’est pas activée dans Supabase. Active « Allow manual linking » dans Authentication > Sign In / Providers, puis réessaie.';
            }
            if (/anonymous.*disabled|anonymous sign.?ins.*disabled/i.test(message + ' ' + code)) {
                return 'Les sessions invitées sont désactivées dans Supabase. Active « Allow anonymous sign-ins » dans Authentication > Sign In / Providers.';
            }
            if (/redirect.*allow|redirect.*not allowed/i.test(message)) {
                return 'Supabase refuse l’adresse de retour. Dans Authentication > URL Configuration, définis https://alba-travel-three.vercel.app comme Site URL et ajoute https://alba-travel-three.vercel.app/** aux Redirect URLs. Tu peux conserver aussi l’adresse Netlify si tu l’utilises encore.';
            }
            if (/already registered|already been registered|user already registered|email.*taken/i.test(message)) {
                return 'Cette adresse possède déjà un compte. Utilise « J’ai déjà un compte · Me connecter ».';
            }
            if (/rate limit|too many requests/i.test(message)) {
                return 'Trop de tentatives rapprochées. Attends quelques minutes avant de réessayer.';
            }
            return message;
        }

        async function createAlbaAccount() {
            const email = document.getElementById('account-email').value.trim();
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setAccountMessage('Entre une adresse e-mail valide.');
            const button = document.getElementById('account-create-button');
            if (button?.disabled) return;
            if (button) { button.disabled = true; button.textContent = 'Préparation…'; button.setAttribute('aria-busy', 'true'); }
            setAccountMessage('Préparation de ton compte et sauvegarde de tes voyages…');
            try {
                // On établit d'abord la session invitée et on pousse les voyages avant toute liaison d'identité.
                storageMode = 'hybrid';
                localStorage.setItem('alba_storage_mode', 'hybrid');
                await initCloudSync({ throwOnError: true });
                if (!albaUserId) throw new Error('La session ALBA n’est pas prête. Vérifie ta connexion puis réessaie.');
                const { data: userData, error: userError } = await supabaseClient.auth.getUser();
                if (userError) throw userError;
                const user = userData.user;
                if (!user) throw new Error('Aucune session active. Ferme cette fenêtre, attends la connexion cloud puis réessaie.');
                if (!user.is_anonymous) {
                    setAccountMessage('Un compte est déjà connecté sur cet appareil. Utilise la connexion ou déconnecte-toi avant de créer un autre compte.');
                    return;
                }
                // Sauvegarde complète avant conversion : l'identifiant propriétaire ne change pas.
                await syncTripsToCloud();
                const { error } = await supabaseClient.auth.updateUser(
                    { email },
                    { emailRedirectTo: location.origin + location.pathname }
                );
                if (error) throw error;
                await openAccountModal();
                setAccountMessage('Demande envoyée. Ouvre le mail de confirmation sur cet appareil. Après validation, reviens ici pour définir ton mot de passe. Tes voyages ont été sauvegardés avant la liaison.');
            } catch (error) {
                console.error('Création compte ALBA:', error);
                setAccountMessage(explainAccountError(error));
            } finally {
                if (button) { button.disabled = false; button.textContent = 'Créer mon compte'; button.setAttribute('aria-busy', 'false'); }
            }
        }
        async function setAlbaPassword() {
            const password = document.getElementById('account-new-password').value;
            if (password.length < 8) return setAccountMessage('Choisis un mot de passe de 8 caractères minimum.');
            try {
                const { data: { user } } = await supabaseClient.auth.getUser();
                if (!user?.email_confirmed_at || user.is_anonymous) return setAccountMessage('Confirme d’abord ton adresse e-mail.');
                const { error } = await supabaseClient.auth.updateUser({ password });
                if (error) throw error;
                storageMode = 'hybrid';
                localStorage.setItem('alba_storage_mode', 'hybrid');
                await initCloudSync({ throwOnError: true });
                await syncTripsToCloud();
                await openAccountModal();
                setAccountMessage('Mot de passe enregistré. Ton compte ALBA est prêt à être utilisé sur un autre appareil.');
            } catch (error) {
                setAccountMessage(error.message || 'Impossible d’enregistrer le mot de passe.');
            }
        }
        async function loginAlbaAccount() {
            const email = document.getElementById('account-email').value.trim();
            const password = document.getElementById('account-password').value;
            if (!email || !password) return setAccountMessage('Renseigne ton e-mail et ton mot de passe.');
            setAccountMessage('Connexion…');
            try {
                const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
                if (error) throw error;
                storageMode = 'hybrid';
                localStorage.setItem('alba_storage_mode', 'hybrid');
                await initCloudSync();
                await openAccountModal();
                setAccountMessage('Connexion réussie. Tes voyages sont récupérés.');
            } catch (error) {
                console.error('Connexion ALBA:', error);
                setAccountMessage(error.message || 'Connexion impossible. Vérifie tes identifiants.');
            }
        }
        async function resetAlbaPassword() {
            const email = document.getElementById('account-email').value.trim();
            if (!email) return setAccountMessage('Entre ton adresse e-mail pour recevoir le lien de réinitialisation.');
            try {
                const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
                if (error) throw error;
                setAccountMessage('Si cette adresse possède un compte, un e-mail de réinitialisation vient d’être envoyé.');
            } catch (error) {
                setAccountMessage(error.message || 'Impossible d’envoyer le lien.');
            }
        }
        async function signOutAlbaAccount() {
            if (!window.confirm('Se déconnecter de ce compte sur cet appareil ? Les voyages enregistrés dans ton compte resteront dans le cloud.')) return;
            try {
                await syncTripsToCloud();
                const { error } = await supabaseClient.auth.signOut();
                if (error) throw error;
                // Déconnexion uniquement : les copies locales des voyages sont conservées.
                location.reload();
            } catch (error) {
                setAccountMessage(error.message || 'Déconnexion impossible pour le moment.');
            }
        }

        function setStorageMode(mode) {
            if (!['local','hybrid'].includes(mode)) return;
            const previous = storageMode;
            storageMode = mode;
            localStorage.setItem('alba_storage_mode', mode);
            document.querySelectorAll('[data-storage-choice]').forEach(btn => {
                const active = btn.dataset.storageChoice === mode;
                btn.classList.toggle('ring-2', active); btn.classList.toggle('ring-sand', active); btn.classList.toggle('bg-sandLight', active);
            });
            const status = document.getElementById('storage-mode-status');
            if (status) status.textContent = mode === 'local' ? 'Mode local : aucune donnée de voyage n’est envoyée au cloud.' : 'Mode cloud : copie locale + synchronisation entre appareils quand Internet est disponible.';
            if (mode === 'local' && previous === 'hybrid') {
                if (tripRealtimeChannel) { supabaseClient.removeChannel(tripRealtimeChannel); tripRealtimeChannel = null; }
                albaUserId = null;
                const cloudStatus = document.getElementById('cloud-sync-status');
                if (cloudStatus) cloudStatus.textContent = 'Stockage local';
            }
            if (mode === 'hybrid' && previous !== 'hybrid') initCloudSync();
            showToast(mode === 'local' ? 'ALBA Local activé' : 'Synchronisation ALBA activée');
        }
        async function saveToCloudNow() {
            const button = document.querySelector('button[onclick="saveToCloudNow()"]');
            if (button) { button.disabled = true; button.textContent = 'Sauvegarde en cours…'; }
            try {
                storageMode = 'hybrid';
                localStorage.setItem('alba_storage_mode', 'hybrid');
                await initCloudSync({ throwOnError: true });
                if (!albaUserId) throw new Error('La session cloud n’est pas prête. Réessaie dans un instant.');
                await syncTripsToCloud();
                lastSyncError = '';
                setCloudSyncStatus('Sauvegarde cloud terminée');
                showToast('Tous les voyages de cet appareil sont sauvegardés');
            } catch (error) {
                lastSyncError = error?.message || 'Sauvegarde impossible';
                setCloudSyncStatus('Sauvegarde impossible · copie locale conservée');
                showToast(explainAccountError(error));
            } finally {
                if (button) { button.disabled = false; button.textContent = 'Sauvegarder maintenant'; }
                refreshStoragePreferenceUI();
            }
        }

        function refreshStoragePreferenceUI() {
            document.querySelectorAll('[data-storage-choice]').forEach(btn => {
                const active = btn.dataset.storageChoice === storageMode;
                btn.classList.toggle('ring-2', active); btn.classList.toggle('ring-sand', active); btn.classList.toggle('bg-sandLight', active);
            });
            const status = document.getElementById('storage-mode-status');
            if (status) status.textContent = storageMode === 'local' ? 'Mode local : aucune donnée de voyage n’est envoyée au cloud.' : 'Mode cloud : copie locale + synchronisation entre appareils quand Internet est disponible.';
        }
        if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (currentThemePreference === 'system') applyTheme(); });

        function loadState() {
            // Read current data first, then the historical copy. Never overwrite an unreadable store.
            let found = false;
            for (const key of [STORAGE_KEY, 'noma_travel_v4_state']) {
                try {
                    const raw = localStorage.getItem(key);
                    if (!raw) continue;
                    found = true;
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed.trips)) {
                        if (!Array.isArray(parsed.templates)) parsed.templates = [];
                        return parsed;
                    }
                } catch (e) { console.warn('Lecture locale impossible', e); }
            }
            if (found) {
                localStateReadError = true;
                return { trips: [], templates: [] };
            }
            const freshState = { trips: initialTrips.map(trip => ({ ...trip, id: crypto.randomUUID() })), templates: defaultTemplates };
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(freshState)); }
            catch (e) { console.warn('Initialisation locale impossible', e); }
            return freshState;
        }

        function ensureUuid(value) {
            const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            return valid.test(String(value || '')) ? value : crypto.randomUUID();
        }

        function saveState() {
            if (localStateReadError) { showToast('Sauvegarde bloquée : données locales à récupérer'); return false; }
            const changedTrip = activeTripId ? state.trips.find(t => t.id === activeTripId) : null;
            if (changedTrip) changedTrip.updated_at = new Date().toISOString();
            try {
                write29(JSON.stringify(state));
            } catch (e) {
                showToast('Stockage local saturé (photo trop lourde)');
                return false;
            }
            if (!isHydrating && albaUserId && storageMode === 'hybrid') scheduleCloudSync();
            return true;
        }

        function setCloudSyncStatus(message) {
            const status = document.getElementById('cloud-sync-status');
            if (status) status.textContent = message;
            const preferenceStatus = document.getElementById('storage-mode-status');
            if (preferenceStatus && storageMode === 'hybrid' && message) {
                preferenceStatus.textContent = message;
            }
        }

        function scheduleCloudSync() {
            if (storageMode !== 'hybrid') return;
            setCloudSyncStatus(navigator.onLine ? 'Modifications en attente de sauvegarde…' : 'Hors ligne · copie locale conservée');
            clearTimeout(syncTimer);
            syncTimer = setTimeout(() => {
                syncQueue = syncQueue.catch(() => {}).then(async () => {
                    try {
                        await syncTripsToCloud();
                        cloudRetryDelay = 1500;
                        clearTimeout(cloudRetryTimer);
                        cloudRetryTimer = null;
                        lastSyncError = '';
                        setCloudSyncStatus('Synchronisé');
                    } catch (err) {
                        lastSyncError = err?.message || 'Erreur de synchronisation';
                        console.error('ALBA cloud sync:', err);
                        setCloudSyncStatus('À synchroniser · copie locale conservée');
                        if (navigator.onLine) {
                            clearTimeout(cloudRetryTimer);
                            cloudRetryTimer = setTimeout(() => scheduleCloudSync(), cloudRetryDelay);
                            cloudRetryDelay = Math.min(cloudRetryDelay * 2, 60000);
                        }
                    }
                });
            }, 450);
        }

function normalizeAlbaTripTitle(value) {
            return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
        }
        function isProtectedLocalTrip(trip) {
            const title = normalizeAlbaTripTitle(trip?.title);
            return title.includes('omani dreams') || title.includes('roadtrip algerie');
        }

                async function syncTripsToCloud() {
            if (localStateReadError || storageMode !== 'hybrid' || !albaUserId || !Array.isArray(state.trips)) return;
            if (!navigator.onLine) throw new Error('Hors ligne');
            const writableTrips = state.trips.filter(trip => trip._albaRole !== 'viewer' && !isProtectedLocalTrip(trip));
            const currentOwnedIds = new Set(writableTrips.filter(t => !t._albaOwnerId || t._albaOwnerId === albaUserId).map(t => t.id));
            const protectedLocalIds = new Set((state.trips || []).filter(isProtectedLocalTrip).map(t => t.id));
            const removedOwnedIds = [...knownCloudTripIds].filter(id => !protectedLocalIds.has(id) && !currentOwnedIds.has(id));
            for (const trip of writableTrips) {
                trip.id = ensureUuid(trip.id);
                const row = {
                    title: trip.title || 'Voyage sans titre',
                    data: trip,
                    updated_at: new Date().toISOString()
                };
                if (trip._albaOwnerId && trip._albaOwnerId !== albaUserId) {
                    const { error } = await supabaseClient.from('trips').update(row).eq('id', trip.id);
                    if (error) throw error;
                } else {
                    const { error } = await supabaseClient.from('trips').upsert({
                        ...row, id: trip.id, owner_id: albaUserId
                    }, { onConflict: 'id' });
                    if (error) throw error;
                    trip._albaOwnerId = albaUserId;
                    trip._albaRole = 'owner';
                }
            }
            for (const id of removedOwnedIds) {
                const { error } = await supabaseClient.from('trips').delete().eq('id', id).eq('owner_id', albaUserId);
                if (error) throw error;
            }
            knownCloudTripIds = currentOwnedIds;
            lastSyncError = '';
        }

        async function hashInviteToken(token) {
            const bytes = new TextEncoder().encode(token);
            const digest = await crypto.subtle.digest('SHA-256', bytes);
            return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
        }

        async function createTripInvite() {
            const trip = getTrip();
            if (!trip || !albaUserId) return showToast('Connexion en cours, réessaie dans un instant');
            if (trip._albaRole && trip._albaRole !== 'owner') return showToast('Seul le propriétaire peut inviter');
            const role = document.getElementById('invite-role-select')?.value || 'editor';
            const tokenBytes = new Uint8Array(32);
            crypto.getRandomValues(tokenBytes);
            const token = [...tokenBytes].map(b => b.toString(16).padStart(2, '0')).join('');
            const tokenHash = await hashInviteToken(token);
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
            const { error } = await supabaseClient.rpc('create_trip_invite', {
                p_trip_id: trip.id, p_token_hash: tokenHash, p_expires_at: expiresAt, p_role: role
            });
            if (error) {
                console.error('Création invitation:', error);
                return showToast(error.message || 'Impossible de créer le lien');
            }
            const inviteUrl = `${location.origin}${location.pathname}#join=${token}`;
            const output = document.getElementById('share-json-area');
            output.value = inviteUrl;
            output.classList.remove('hidden');
            const actions = document.getElementById('share-modal-actions');
            actions.innerHTML = `
                <button onclick="copyShareCode()" class="w-full bg-ink text-white text-xs font-semibold py-3 rounded-xl">Copier le lien d’invitation</button>
            `;
            showToast('Lien créé • valable 7 jours');
        }

        async function acceptTripInviteFromUrl() {
            const match = location.hash.match(/(?:^|[#&])join=([a-f0-9]{64})/i);
            if (!match) return;
            const token = match[1];
            try {
                const tokenHash = await hashInviteToken(token);
                const { data, error } = await supabaseClient.rpc('accept_trip_invite', { p_token_hash: tokenHash });
                if (error) throw error;
                history.replaceState(null, '', location.pathname + location.search);
                showToast('Invitation acceptée ! Le voyage est ajouté.');
                const displayName = window.prompt('Comment afficher ton prénom aux autres participants ?');
                if (displayName && displayName.trim()) {
                    const tripId = typeof data === 'string' ? data : data?.trip_id || data?.id;
                    if (tripId) {
                        const { error: nameError } = await supabaseClient.rpc('set_trip_member_name', {
                            p_trip_id: tripId, p_display_name: displayName.trim().slice(0, 50)
                        });
                        if (nameError) console.warn('Enregistrement du nom du participant:', nameError);
                    }
                }
                return data;
            } catch (error) {
                console.error('Acceptation invitation:', error);
                showToast(error.message || 'Lien invalide ou expiré');
            }
        }

        async function subscribeToTripChanges() {
            if (!activeTripId || !window.supabase || !albaUserId || storageMode !== 'hybrid' || isProtectedLocalTrip(getTrip())) return;
            if (tripRealtimeChannel) await supabaseClient.removeChannel(tripRealtimeChannel);
            tripRealtimeChannel = supabaseClient.channel(`alba-trip-${activeTripId}`)
                .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${activeTripId}` }, payload => {
                    const row = payload.new;
                    const index = state.trips.findIndex(t => t.id === row.id);
                    if (index < 0 || !row.data || isApplyingRemoteTrip) return;
                    const current = state.trips[index];
                    // Supabase Realtime renvoie aussi nos propres upserts. Comparer l'horodatage
                    // contenu dans le voyage (et non updated_at de la ligne, écrit après coup)
                    // évite de présenter chaque autosauvegarde comme une modification d'un compagnon.
                    const remoteUpdatedAt = row.data.updated_at || row.updated_at;
                    const currentUpdatedAt = current.updated_at;
                    if (currentUpdatedAt && remoteUpdatedAt &&
                        new Date(currentUpdatedAt).getTime() >= new Date(remoteUpdatedAt).getTime()) return;
                    isApplyingRemoteTrip = true;
                    state.trips[index] = { ...row.data, id: row.id, title: row.title, _albaOwnerId: row.owner_id, _albaRole: current._albaRole || 'editor' };
                    write29(JSON.stringify(state));
                    if (activeTripId === row.id) refreshTripUI();
                    isApplyingRemoteTrip = false;
                    showToast('Voyage mis à jour par un compagnon');
                })
                .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_inspiration_votes', filter: `trip_id=eq.${activeTripId}` }, async () => {
                    await loadTripVotes();
                    if (activeTripId) renderInspirations();
                })
                .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter: `trip_id=eq.${activeTripId}` }, async () => {
                    await refreshTripGroupMode();
                    await loadTripVotes();
                })
                .subscribe();
        }

        let cloudInitPromise = null;
        function initCloudSync(options = {}) {
            if (!cloudInitPromise) cloudInitPromise = hydrateCloud().finally(() => { cloudInitPromise = null; });
            return options.throwOnError ? cloudInitPromise : cloudInitPromise.catch(() => {});
        }
        async function hydrateCloud() {
            if (localStateReadError) { setCloudSyncStatus('Données locales à récupérer · aucune copie écrasée'); return; }
            if (storageMode === 'hybrid' && (!navigator.onLine || !window.supabase)) {
                setCloudSyncStatus('Hors ligne · voyages sur cet appareil');
                throw new Error('Cloud indisponible');
            }
            if (storageMode === 'local') {
                albaUserId = null;
                const status = document.getElementById('cloud-sync-status');
                if (status) status.textContent = 'Stockage local';
                renderHome();
                return;
            }
            try {
                let { data: { session } } = await supabaseClient.auth.getSession();
                if (!session) {
                    const { data, error } = await supabaseClient.auth.signInAnonymously();
                    if (error) throw error;
                    session = data.session;
                }
                albaUserId = session?.user?.id;
                if (!albaUserId) throw new Error('Session utilisateur absente');

                const [{ data: rows, error }, { data: memberships, error: membershipError }] = await Promise.all([
                    supabaseClient.from('trips').select('id,owner_id,title,data,updated_at').order('updated_at', { ascending: false }),
                    supabaseClient.from('trip_members').select('trip_id,role').eq('user_id', albaUserId)
                ]);
                if (error) throw error;
                if (membershipError) throw membershipError;
                const roleByTrip = new Map((memberships || []).map(m => [m.trip_id, m.role]));

                isHydrating = true;
                const localById = new Map((state.trips || []).map(t => [t.id, t]));
                const protectedLocalTrips = (state.trips || []).filter(isProtectedLocalTrip);
                const protectedLocalTitles = new Set(protectedLocalTrips.map(t => normalizeAlbaTripTitle(t.title)));
                const cloudTrips = (rows || []).filter(row => !protectedLocalTitles.has(normalizeAlbaTripTitle(row.title || row.data?.title))).map(row => {
                    const role = row.owner_id === albaUserId ? 'owner' : (roleByTrip.get(row.id) || 'viewer');
                    const local = localById.get(row.id);
                    const localIsNewer = role !== 'viewer' && local?.updated_at && row.updated_at && new Date(local.updated_at).getTime() > new Date(row.updated_at).getTime();
                    const source = localIsNewer ? local : (row.data || {});
                    return { ...source, id: row.id, title: source.title || row.title || 'Voyage', updated_at: localIsNewer ? local.updated_at : row.updated_at, _albaOwnerId: row.owner_id, _albaRole: role };
                });
                knownCloudTripIds = new Set(cloudTrips.filter(t => t._albaRole === 'owner').map(t => t.id));
                const cloudIds = new Set(cloudTrips.map(t => t.id));
                // Identity is the trip ID, never the title.
                const localTrips = (state.trips || []).filter(t => isProtectedLocalTrip(t) || !cloudIds.has(t.id));
                // Cloud wins for existing IDs/titles; genuinely local trips are migrated once.
                state.trips = [...cloudTrips, ...localTrips];
                state.trips.forEach(t => { t.id = ensureUuid(t.id); });
                write29(JSON.stringify(state));
                isHydrating = false;
                if (localTrips.length) await syncTripsToCloud();
                await acceptTripInviteFromUrl();
                if (location.hash === '') {
                    const { data: refreshedRows } = await supabaseClient.from('trips').select('id,owner_id,title,data,updated_at').order('updated_at', { ascending: false });
                    const { data: refreshedMemberships } = await supabaseClient.from('trip_members').select('trip_id,role').eq('user_id', albaUserId);
                    const refreshedRoles = new Map((refreshedMemberships || []).map(m => [m.trip_id, m.role]));
                    const protectedLocalTrips = (state.trips || []).filter(isProtectedLocalTrip);
                    const protectedLocalTitles = new Set(protectedLocalTrips.map(t => normalizeAlbaTripTitle(t.title)));
                    const refreshedTrips = (refreshedRows || []).filter(row => !protectedLocalTitles.has(normalizeAlbaTripTitle(row.title || row.data?.title))).map(row => {
                        const role = row.owner_id === albaUserId ? 'owner' : (refreshedRoles.get(row.id) || 'viewer');
                        const local = state.trips.find(t => t.id === row.id);
                        const localIsNewer = role !== 'viewer' && local?.updated_at && row.updated_at && new Date(local.updated_at).getTime() > new Date(row.updated_at).getTime();
                        const source = localIsNewer ? local : (row.data || {});
                        return { ...source, id: row.id, title: source.title || row.title || 'Voyage', updated_at: localIsNewer ? local.updated_at : row.updated_at, _albaOwnerId: row.owner_id, _albaRole: role };
                    });
                    if (refreshedTrips.length) {
                        const refreshedIds = new Set(refreshedTrips.map(t => t.id));
                        const localOnly = state.trips.filter(t => isProtectedLocalTrip(t) || !refreshedIds.has(t.id));
                        state.trips = [...refreshedTrips, ...localOnly];
                        await syncTripsToCloud();
                    }
                }
                renderHome();
                const status = document.getElementById('cloud-sync-status');
                if (status) status.textContent = 'Synchronisé';
                console.info(`ALBA: ${cloudTrips.length} voyage(s) récupéré(s), ${localTrips.length} migré(s).`);
            } catch (err) {
                isHydrating = false;
                lastSyncError = err?.message || 'Connexion cloud impossible';
                console.error('ALBA cloud init:', err);
                const status = document.getElementById('cloud-sync-status');
                if (status) status.textContent = 'Hors ligne · copie locale conservée';
                showToast('Mode hors ligne — les données restent sur cet appareil');
                throw err;
            }
        }

        function getTrip() {
            return state.trips.find(t => t.id === activeTripId);
        }

        // Tableau de préparation : calcul local, sans API ni modification des données.
        async function renderTripReadiness() {
            const trip = getTrip();
            const root = document.getElementById('trip-readiness-card');
            if (!trip || !root) return;
            const tripId = trip.id;
            const allSteps = Object.values(trip.itinerary || {}).flat().filter(Boolean);
            const lists = Object.values(trip.tabChecklists || {}).flat().filter(Boolean);
            const todoItems = (trip.todos || []).filter(Boolean);
            const tasks = [...lists, ...todoItems];
            const doneTasks = tasks.filter(item => item.done).length;
            const reservations = (trip.reservations || []).filter(Boolean);
            const incompleteReservations = reservations.filter(item => !item.date || !item.time || !item.location || (!item.reference && !item.url));
            const hasDates = !!(trip.startDate && trip.endDate);
            const flights = (trip.flights || []).filter(Boolean);
            const rentals = (trip.rentals || []).filter(Boolean);
            const hasTransport = flights.length > 0 || rentals.length > 0;
            const checks = [
                {label:'Dates du voyage', detail:hasDates ? 'Départ et retour renseignés' : 'Ajoute les dates de départ et de retour', ready:hasDates, tab:'apercu', weight:20},
                {label:'Itinéraire', detail:allSteps.length ? allSteps.length + ' étape(s) planifiée(s)' : 'Ajoute au moins une étape à ton programme', ready:allSteps.length>0, tab:'itineraire', weight:25},
                {label:'Tâches & checklists', detail:tasks.length ? doneTasks + ' / ' + tasks.length + ' tâche(s) terminée(s)' : 'Aucune tâche ajoutée pour le moment', ratio:tasks.length ? doneTasks/tasks.length : 0, tab:'itineraire', weight:25},
            ];
            if (reservations.length) checks.push({label:'Réservations',detail:incompleteReservations.length ? incompleteReservations.length+' réservation(s) à compléter' : reservations.length+' réservation(s) avec les informations essentielles',ready:incompleteReservations.length===0,tab:'inspirations',weight:15});
            if (hasTransport) checks.push({label:'Transport',detail:flights.length+' vol(s) · '+rentals.length+' location(s)',ready:true,tab:'apercu',weight:15});

            // Lecture des seuls métadonnées des documents privés, jamais du contenu des fichiers.
            let documentCount = null;
            if (albaUserId && storageMode === 'hybrid' && supabaseClient) {
                try {
                    const {data,error} = await supabaseClient.from('trip_files').select('id').eq('trip_id',tripId).eq('category','document');
                    if (!error && getTrip()?.id === tripId) documentCount = (data || []).length;
                } catch (err) { console.warn('Vérification des documents ALBA:',err); }
            }
            if (getTrip()?.id !== tripId) return;

            const totalWeight = checks.reduce((sum,item)=>sum+item.weight,0);
            const earned = checks.reduce((sum,item)=>sum+item.weight*(item.ratio !== undefined ? item.ratio : (item.ready ? 1 : 0)),0);
            const score = totalWeight ? Math.round(earned/totalWeight*100) : 0;
            const pending = checks.filter(item=>item.ratio !== undefined ? item.ratio<1 : !item.ready).length;
            const scoreEl=document.getElementById('trip-readiness-score');
            const progress=document.getElementById('trip-readiness-progress');
            const summary=document.getElementById('trip-readiness-summary');
            const itemsEl=document.getElementById('trip-readiness-items');
            if(scoreEl) scoreEl.textContent=String(score);
            document.getElementById('alba-readiness-ring')?.style.setProperty('--score',score+'%');
            if(progress) progress.style.width=score+'%';
            if(summary) summary.textContent=pending ? pending+' point(s) à vérifier avant le départ' : 'Les informations essentielles sont renseignées';
            if(itemsEl) itemsEl.innerHTML=checks.map(item=>{
                const complete=item.ratio !== undefined ? item.ratio>=1 : item.ready;
                const partial=item.ratio !== undefined && item.ratio>0 && item.ratio<1;
                const icon=complete?'check-circle-2':(partial?'circle-dot':'alert-circle');
                const color=complete?'text-emerald-600':(partial?'text-sand':'text-muted');
                return '<button type="button" onclick="switchTab(\''+item.tab+'\')" class="w-full flex items-center gap-2.5 text-left py-1.5 group"><i data-lucide="'+icon+'" class="w-4 h-4 '+color+' shrink-0"></i><span class="flex-1 min-w-0"><span class="block text-[11px] font-semibold text-ink">'+item.label+'</span><span class="block text-[9px] text-muted">'+item.detail+'</span></span><i data-lucide="chevron-right" class="w-3.5 h-3.5 text-muted"></i></button>';
            }).join('');

            const alerts=[];
            if (trip.startDate) {
                const today=new Date(); today.setHours(0,0,0,0);
                const departure=new Date(trip.startDate+'T00:00:00');
                if (!Number.isNaN(departure.getTime())) {
                    const days=Math.round((departure-today)/86400000);
                    if (days>=0 && days<=30) {
                        const urgency=days<=3?'urgent':(days<=7?'soon':'normal');
                        alerts.push({title:days===0?'Départ aujourd’hui':(days===1?'Départ demain':'Départ dans '+days+' jours'),detail:'Vérifie les documents, les horaires et les confirmations avant de partir.',tab:'apercu',urgency});
                    }
                }
            }
            if (flights.length) {
                const missing=flights.filter(f=>!f.number||!f.depDate||!f.depTime||!f.depCity||!f.arrCity);
                const noBoardingPass=flights.filter(f=>!f.image);
                if(missing.length) alerts.push({title:'Informations de vol incomplètes',detail:missing.length+' vol(s) sans toutes les informations essentielles.',tab:'apercu',urgency:'soon'});
                if(noBoardingPass.length) alerts.push({title:'Billet ou carte d’embarquement à joindre',detail:noBoardingPass.length+' vol(s) sans document attaché dans la fiche du vol.',tab:'apercu',urgency:'normal'});
                if(trip.startDate && flights.some(f=>f.depDate && f.depDate<trip.startDate)) alerts.push({title:'Vérifie les dates des vols',detail:'Au moins un vol est daté avant le début du séjour.',tab:'apercu',urgency:'soon'});
            }
            if(reservations.length && incompleteReservations.length) alerts.push({title:'Réservations à compléter',detail:'Ajoute les horaires, adresses et références manquantes.',tab:'inspirations',urgency:'soon'});
            if(documentCount===0) alerts.push({title:'Coffre-fort encore vide',detail:'Pense à y déposer passeport ou pièce d’identité, assurance et confirmations utiles.',tab:'apercu',urgency:'normal'});
            else if(documentCount>0) alerts.push({title:'Documents enregistrés',detail:documentCount+' fichier(s) dans le coffre-fort. Vérifie que les documents de voyage indispensables y figurent.',tab:'apercu',urgency:'normal'});
            const alertEl=document.getElementById('trip-readiness-alerts');
            if(alertEl) {
                alertEl.innerHTML=alerts.length ? '<p class="text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">À ne pas oublier</p>'+alerts.map(a=>{
                    const icon=a.urgency==='urgent'?'alert-triangle':(a.urgency==='soon'?'clock-3':'info');
                    const tone=a.urgency==='urgent'?'text-red-600':(a.urgency==='soon'?'text-amber-600':'text-sand');
                    return '<button type="button" onclick="switchTab(\''+a.tab+'\')" class="w-full flex items-start gap-2 rounded-xl bg-stoneBg p-2.5 text-left"><i data-lucide="'+icon+'" class="w-4 h-4 '+tone+' shrink-0 mt-0.5"></i><span class="min-w-0"><span class="block text-[10px] font-semibold text-ink">'+a.title+'</span><span class="block text-[9px] text-muted">'+a.detail+'</span></span></button>';
                }).join('') : '<p class="text-[10px] text-emerald-700">Aucune alerte particulière pour le moment.</p>';
            }
            if(window.lucide) lucide.createIcons();
        }

        function closeDepartureMode() {
            document.getElementById('departure-mode')?.classList.add('hidden');
        }

        function openDepartureMode() {
            const trip=getTrip();
            if(!trip) return;
            const panel=document.getElementById('departure-mode');
            panel.classList.remove('hidden');
            const safe=v=>escapePrintHtml(String(v ?? ''));
            const title=document.getElementById('departure-title');
            const subtitle=document.getElementById('departure-subtitle');
            if(title) title.textContent=trip.title || 'Mode départ';
            if(subtitle) subtitle.textContent=trip.destination || 'Tes informations essentielles, au même endroit';
            const countdown=document.getElementById('departure-countdown');
            if(trip.startDate) {
                const today=new Date();today.setHours(0,0,0,0);
                const start=new Date(trip.startDate+'T00:00:00');
                const days=Math.round((start-today)/86400000);
                const label=days>0?'Départ dans '+days+' jour(s)':days===0?'Départ aujourd’hui': 'Voyage commencé il y a '+Math.abs(days)+' jour(s)';
                countdown.innerHTML='<p class="text-[10px] uppercase tracking-wider text-muted">Calendrier</p><p class="text-lg font-bold text-ink mt-1">'+safe(label)+'</p><p class="text-[10px] text-muted mt-1">'+safe(new Date(trip.startDate+'T12:00:00').toLocaleDateString('fr-FR'))+(trip.endDate?' — '+safe(new Date(trip.endDate+'T12:00:00').toLocaleDateString('fr-FR')):'')+'</p>';
            } else countdown.innerHTML='<p class="text-xs text-muted">Ajoute les dates du voyage pour afficher le compte à rebours.</p>';

            const transport=document.getElementById('departure-transport');
            const flights=(trip.flights||[]).filter(Boolean);
            const rentals=(trip.rentals||[]).filter(Boolean);
            const transportCards=[];
            flights.forEach(f=>{
                const route=[f.depCity,f.arrCity].filter(Boolean).map(safe).join(' → ');
                const when=[f.depDate,f.depTime].filter(Boolean).map(safe).join(' · ');
                const info=[f.airline,f.number].filter(Boolean).map(safe).join(' · ');
                transportCards.push('<article class="rounded-2xl bg-white border border-borderSubtle p-3 space-y-2"><div class="flex items-center justify-between gap-2"><p class="text-[11px] font-bold text-ink">'+(info||'Vol')+'</p><span class="text-[9px] text-sand font-semibold">VOL</span></div><p class="text-xs font-semibold text-ink">'+(route||'Trajet à compléter')+'</p><p class="text-[10px] text-muted">'+(when||'Date et heure à renseigner')+'</p><div class="flex flex-wrap gap-2 text-[10px] text-muted">'+(f.depIata?'<span>Départ '+safe(f.depIata)+'</span>':'')+(f.arrIata?'<span>Arrivée '+safe(f.arrIata)+'</span>':'')+(f.terminal?'<span>Terminal '+safe(f.terminal)+'</span>':'')+(f.gate?'<span>Porte '+safe(f.gate)+'</span>':'')+(f.seat?'<span>Siège '+safe(f.seat)+'</span>':'')+'</div>'+(f.pnr?'<p class="text-[10px] bg-stoneBg rounded-lg p-2">Référence : <strong>'+safe(f.pnr)+'</strong></p>':'<p class="text-[9px] text-amber-700">Référence de réservation manquante</p>')+(f.image?'<p class="text-[9px] text-emerald-700">Billet / carte d’embarquement joint(e) à la fiche du vol</p>':'<p class="text-[9px] text-muted">Aucun billet joint à la fiche</p>')+'</article>');
            });
            rentals.forEach(r=>{
                const details=[r.vehicle,r.agency].filter(Boolean).map(safe).join(' · ');
                transportCards.push('<article class="rounded-2xl bg-white border border-borderSubtle p-3 space-y-1.5"><p class="text-[11px] font-bold text-ink">'+(details||'Location')+'</p>'+(r.pickup?'<p class="text-[10px] text-muted">Prise en charge : '+safe(r.pickup)+'</p>':'')+(r.pnr?'<p class="text-[10px] text-muted">Référence : '+safe(r.pnr)+'</p>':'')+(r.contact?'<p class="text-[10px] text-muted">Contact : '+safe(r.contact)+'</p>':'')+'</article>');
            });
            transport.innerHTML=transportCards.length?transportCards.join(''):'<div class="rounded-xl bg-white border border-borderSubtle p-3 text-[10px] text-muted">Aucun vol ou véhicule enregistré. Tu peux les ajouter dans l’aperçu.</div>';

            const reservations=(trip.reservations||[]).filter(Boolean).slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'').localeCompare(b.time||''));
            const reservationEl=document.getElementById('departure-reservations');
            reservationEl.innerHTML=reservations.length?reservations.map(r=>{
                const mapQuery=r.location?encodeURIComponent(r.location):'';
                const maps=mapQuery?'<a class="text-[10px] font-semibold text-sand underline" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query='+mapQuery+'">Ouvrir l’adresse</a>':'';
                const booking=r.url && /^https?:\/\//i.test(r.url)?'<a class="text-[10px] font-semibold text-sand underline" target="_blank" rel="noopener noreferrer" href="'+safe(r.url)+'">Confirmation</a>':'';
                return '<article class="rounded-2xl bg-white border border-borderSubtle p-3 space-y-1.5"><div class="flex items-center justify-between gap-2"><p class="text-[11px] font-bold text-ink">'+safe(r.name||'Réservation')+'</p><span class="text-[9px] text-sand">'+safe(r.type||'')+'</span></div><p class="text-[10px] text-muted">'+[r.date?new Date(r.date+'T12:00:00').toLocaleDateString('fr-FR'):'',r.time||''].filter(Boolean).map(safe).join(' · ')+'</p>'+(r.location?'<p class="text-[10px] text-muted">'+safe(r.location)+'</p>':'')+(r.reference?'<p class="text-[10px] bg-stoneBg rounded-lg p-2">Référence : <strong>'+safe(r.reference)+'</strong></p>':'')+'<div class="flex gap-3 pt-1">'+maps+booking+'</div></article>';
            }).join(''):'<div class="rounded-xl bg-white border border-borderSubtle p-3 text-[10px] text-muted">Aucune réservation enregistrée pour le moment.</div>';

            const itinerary=document.getElementById('departure-itinerary');
            const steps=Object.entries(trip.itinerary||{}).flatMap(([day,items])=>(items||[]).map(step=>({day,step})));
            itinerary.innerHTML=steps.length?steps.map(({day,step})=>{
                const name=step.title||step.name||step.activity||'Étape';
                const time=step.time||step.startTime||'Horaire non défini';
                const place=step.address||step.location||step.place||'';
                const link=place?'<a target="_blank" rel="noopener" class="text-[10px] text-sand underline" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place)+'">Itinéraire / carte</a>':'';
                return '<article class="rounded-xl bg-white border border-borderSubtle p-3 flex items-start justify-between gap-2"><div class="min-w-0"><p class="text-[9px] uppercase tracking-wider text-sand font-semibold">Jour '+safe(day)+'</p><p class="text-[11px] font-bold text-ink mt-1">'+safe(name)+'</p><p class="text-[10px] text-muted">'+safe(time)+'</p>'+(place?'<p class="text-[10px] text-muted">'+safe(place)+'</p>':'')+link+'</div></article>';
            }).join(''):'<div class="rounded-xl bg-white border border-borderSubtle p-3 text-[10px] text-muted">Ton programme apparaîtra ici dès que tu ajouteras des étapes.</div>';
            if(window.lucide)lucide.createIcons();
        }

        let albaToastTimer;
        function showToast(msg) {
            clearTimeout(albaToastTimer);
            const toast = document.getElementById('toast');
            document.getElementById('toast-message').textContent = msg;
            toast.classList.remove('opacity-0', '-translate-y-2');
            toast.classList.add('opacity-100', 'translate-y-0');
            albaToastTimer = setTimeout(() => {
                toast.classList.add('opacity-0', '-translate-y-2');
                toast.classList.remove('opacity-100', 'translate-y-0');
            }, 2400);
        }

        function closeModal(id) {
            document.getElementById(id).classList.add('hidden');
        }

        function toggleAccordion(id) {
            document.getElementById(id).classList.toggle('hidden');
        }

        // Utilitaire universel d'appui long (iOS Touch + Desktop)
        function bindLongPress(el, callback, ms = 520) {
            if (!el) return;
            let timer = null;
            const start = (e) => {
                if (e.target.closest('button, a, input, select, textarea')) return;
                timer = setTimeout(() => {
                    timer = null;
                    callback(e);
                }, ms);
            };
            const cancel = () => {
                if (timer) {
                    clearTimeout(timer);
                    timer = null;
                }
            };
            el.addEventListener('touchstart', start, { passive: true });
            el.addEventListener('touchend', cancel);
            el.addEventListener('touchmove', cancel);
            el.addEventListener('mousedown', start);
            el.addEventListener('mouseup', cancel);
            el.addEventListener('mouseleave', cancel);
        }

        function pluralize(count, singular, plural) {
            const n = Math.max(0, Number(count)||0);
            return n + ' ' + (n <= 1 ? singular : (plural || singular + 's'));
        }

        // --- HOME HUB (PROCHAIN DÉPART, BADGE BROUILLON, MENU •••) ---
        function renderHome() {
            const visibleTrips = state.trips.filter(t => !t.deletedAt);
            const activeTrip = visibleTrips.find(t => t.status === 'active') || visibleTrips.find(t => t.status !== 'past');
            const upcomingTrips = visibleTrips.filter(t => t.status !== 'past' && t.id !== activeTrip?.id);
            const pastTrips = visibleTrips.filter(t => t.status === 'past');

            const heroEl = document.getElementById('home-hero-container');
            if (activeTrip) {
                const companionsText = activeTrip.companions?.length ? `• Avec ${activeTrip.companions.join(', ')}` : '• Solo';
                const flightsCount = activeTrip.flights?.length || 0;
                const spotsCount = activeTrip.inspirations?.length || 0;
                const daysCount = activeTrip.duration || 1;

                heroEl.innerHTML = `
                    <div onclick="openTrip('${activeTrip.id}')" class="bg-zinc-900 text-white rounded-3xl p-5 shadow-sm cursor-pointer active:scale-[0.99] transition space-y-4 relative">
                        <div class="flex items-center justify-between">
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sand text-white">
                                Prochain départ • ${activeTrip.countdown || 'Planifié'}
                            </span>
                            <div class="flex items-center gap-2">
                                <span class="text-xs text-zinc-400">${pluralize(daysCount, 'jour')}</span>
                                <button onclick="event.stopPropagation(); openTripActionsModal('${activeTrip.id}')" class="w-7 h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 flex items-center justify-center">
                                    <i data-lucide="more-horizontal" class="w-4 h-4"></i>
                                </button>
                            </div>
                        </div>
                        <div>
                            <h2 class="text-xl font-bold tracking-tight">${escapeHtml(activeTrip.title)}</h2>
                            <p class="text-xs text-zinc-400 mt-0.5">${escapeHtml(activeTrip.destination)} ${escapeHtml(companionsText)}</p>
                        </div>
                        <div class="pt-2 border-t border-zinc-800 flex items-center justify-between text-xs">
                            <span class="text-zinc-300">${pluralize(flightsCount, 'vol')} • ${pluralize(spotsCount, 'spot')}</span>
                            <span class="font-semibold text-sand flex items-center gap-1">Ouvrir <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i></span>
                        </div>
                    </div>
                `;
            } else {
                heroEl.innerHTML = `<div class="bg-white rounded-2xl p-5 border border-borderSubtle text-center text-xs text-muted">Aucun voyage actif. Touche <strong>+ Nouveau</strong> en haut à droite pour commencer.</div>`;
            }

            document.getElementById('upcoming-count').textContent = upcomingTrips.length;
            const upEl = document.getElementById('home-upcoming-list');
            upEl.innerHTML = upcomingTrips.length ? upcomingTrips.map(t => {
                const isDraft = t.status === 'draft' || !t.destination || t.destination === 'Destination à définir' || (t.countdown || '').toLowerCase().includes('brouillon');
                const badgeHtml = isDraft
                    ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brandBg/80 text-zinc-700 border border-brandBorder">Brouillon</span>`
                    : `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sandLight text-sand border border-sand/20">${t.countdown || 'Planifié'}</span>`;

                const fCount = t.flights?.length || 0;
                const sCount = t.inspirations?.length || 0;

                return `
                    <div onclick="openTrip('${t.id}')" class="bg-white rounded-2xl p-4 border border-borderSubtle flex items-center justify-between cursor-pointer hover:border-zinc-300 active:scale-[0.99] transition">
                        <div class="min-w-0 pr-2">
                            <div class="flex items-center gap-2 flex-wrap">
                                <h3 class="text-sm font-semibold text-ink truncate">${escapeHtml(t.title)}</h3>
                                ${badgeHtml}
                            </div>
                            <p class="text-xs text-muted mt-0.5 truncate">${escapeHtml(t.destination)} • ${pluralize(t.duration || 1, 'jour')} • ${pluralize(fCount, 'vol')} • ${pluralize(sCount, 'spot')}</p>
                        </div>
                        <button onclick="event.stopPropagation(); openTripActionsModal('${t.id}')" class="w-8 h-8 rounded-full bg-stoneBg hover:bg-zinc-200/70 flex items-center justify-center text-muted shrink-0">
                            <i data-lucide="more-horizontal" class="w-4 h-4"></i>
                        </button>
                    </div>
                `;
            }).join('') : `<p class="text-xs text-muted bg-white p-4 rounded-2xl border border-borderSubtle text-center">Aucun autre voyage à venir ou en brouillon.</p>`;

            const pastEl = document.getElementById('home-past-list');
            pastEl.innerHTML = pastTrips.length ? pastTrips.map(t => `
                <div onclick="openTrip('${t.id}')" class="bg-white/75 rounded-2xl p-3.5 border border-borderSubtle flex items-center justify-between cursor-pointer active:scale-[0.99] transition">
                    <div>
                        <div class="flex items-center gap-2">
                            <h3 class="text-xs font-semibold text-ink">${escapeHtml(t.title)}</h3>
                            <span class="text-[10px] font-medium text-muted bg-stoneBg px-2 py-0.5 rounded-md border border-borderSubtle">Passé</span>
                        </div>
                        <p class="text-[11px] text-muted mt-0.5">${escapeHtml(t.destination)}</p>
                    </div>
                    <button onclick="event.stopPropagation(); openTripActionsModal('${t.id}')" class="w-7 h-7 rounded-full bg-stoneBg flex items-center justify-center text-muted">
                        <i data-lucide="more-horizontal" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            `).join('') : `<p class="text-xs text-muted text-center py-2">Aucun voyage archivé.</p>`;

            document.getElementById('templates-count-label').textContent = `${pluralize(state.templates.length, 'modèle prêt', 'modèles prêts')}`;
            lucide.createIcons();
        }

        // Actions ••• sur un voyage (Dupliquer, Archiver, Mettre en Prochain départ, Supprimer)
        function openTripActionsModal(tripId) {
            const t = state.trips.find(x => x.id === tripId);
            if (!t) return;
            document.getElementById('trip-actions-title').textContent = t.title;
            const isPast = t.status === 'past';
            document.getElementById('trip-actions-buttons').innerHTML = `
                <button onclick="setAsMainActiveTrip('${t.id}')" class="w-full bg-sandLight text-sand text-xs font-semibold py-3 px-4 rounded-xl flex items-center justify-between">
                    <span>Définir comme « Prochain départ »</span>
                    <i data-lucide="star" class="w-4 h-4"></i>
                </button>
                <button onclick="duplicateTrip('${t.id}')" class="w-full bg-stoneBg text-ink text-xs font-semibold py-3 px-4 rounded-xl flex items-center justify-between">
                    <span>Dupliquer ce voyage</span>
                    <i data-lucide="copy" class="w-4 h-4 text-muted"></i>
                </button>
                <button onclick="toggleArchiveTrip('${t.id}')" class="w-full bg-stoneBg text-ink text-xs font-semibold py-3 px-4 rounded-xl flex items-center justify-between">
                    <span>${isPast ? 'Remettre dans À venir' : 'Archiver dans Voyages passés'}</span>
                    <i data-lucide="archive" class="w-4 h-4 text-muted"></i>
                </button>
                <button onclick="deleteTrip('${t.id}')" class="w-full bg-red-50 text-red-600 text-xs font-semibold py-3 px-4 rounded-xl flex items-center justify-between">
                    <span>Déplacer dans la corbeille</span>
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
            `;
            document.getElementById('trip-actions-modal').classList.remove('hidden');
            lucide.createIcons();
        }

        function setAsMainActiveTrip(tripId) {
            state.trips.forEach(t => {
                if (t.id === tripId) { t.status = 'active'; t.updated_at = new Date().toISOString(); }
                else if (t.status === 'active') { t.status = 'upcoming'; t.updated_at = new Date().toISOString(); }
            });
            saveState();
            closeModal('trip-actions-modal');
            renderHome();
            showToast('Défini en Prochain départ');
        }

        function duplicateTrip(tripId) {
            const orig = state.trips.find(x => x.id === tripId);
            if (!orig) return;
            const copy = JSON.parse(JSON.stringify(orig));
            copy.id = 'trip-' + Date.now();
            copy.title = orig.title + ' (Copie)';
            copy.status = 'draft';
            copy.countdown = 'Brouillon';
            copy.updated_at = new Date().toISOString();
            state.trips.unshift(copy);
            saveState();
            closeModal('trip-actions-modal');
            renderHome();
            showToast('Voyage dupliqué');
        }

        function toggleArchiveTrip(tripId) {
            const t = state.trips.find(x => x.id === tripId);
            if (!t) return;
            if (t.status === 'past') {
                t.status = 'upcoming';
                t.countdown = 'Planifié';
            } else {
                t.status = 'past';
                t.countdown = 'Terminé';
            }
            t.updated_at = new Date().toISOString();
            saveState();
            closeModal('trip-actions-modal');
            renderHome();
            showToast(t.status === 'past' ? 'Voyage archivé' : 'Voyage restauré');
        }

        function deleteTrip(tripId) {
            const trip = state.trips.find(x => x.id === tripId);
            if (!trip) return;
            if (!window.confirm(`Déplacer « ${trip.title} » dans la corbeille ? Tu pourras le restaurer.`)) return;
            trip.deletedAt = new Date().toISOString();
            trip.updated_at = trip.deletedAt;
            saveState();
            closeModal('trip-actions-modal');
            renderHome();
            showToast('Voyage déplacé dans la corbeille');
        }
        function openTrashModal() {
            renderTrash();
            document.getElementById('trash-modal').classList.remove('hidden');
            lucide.createIcons();
        }
        function renderTrash() {
            const el = document.getElementById('trash-list');
            const trashed = state.trips.filter(t => t.deletedAt);
            el.innerHTML = trashed.length ? trashed.map(t => `
                <div class="bg-stoneBg rounded-2xl border border-borderSubtle p-3 space-y-2">
                    <div><p class="text-xs font-bold text-ink">${t.title}</p><p class="text-[10px] text-muted">${t.destination || 'Destination non définie'} • Supprimé le ${new Date(t.deletedAt).toLocaleDateString('fr-FR')}</p></div>
                    <div class="grid grid-cols-2 gap-2">
                        <button onclick="restoreTrip('${t.id}')" class="bg-ink text-white rounded-xl py-2 text-[11px] font-semibold">Restaurer</button>
                        <button onclick="permanentlyDeleteTrip('${t.id}')" class="bg-red-50 text-red-600 rounded-xl py-2 text-[11px] font-semibold">Supprimer définitivement</button>
                    </div>
                </div>`).join('') : '<p class="text-xs text-muted text-center py-8">La corbeille est vide.</p>';
        }
        function restoreTrip(tripId) {
            const trip = state.trips.find(t => t.id === tripId);
            if (!trip) return;
            delete trip.deletedAt;
            trip.updated_at = new Date().toISOString();
            saveState(); renderTrash(); renderHome(); showToast('Voyage restauré');
        }
        async function permanentlyDeleteTrip(tripId) {
            const trip = state.trips.find(t => t.id === tripId);
            if (!trip) return;
            if (!window.confirm(`Supprimer définitivement « ${trip.title} » ? Cette action est irréversible.`)) return;
            state.trips = state.trips.filter(t => t.id !== tripId);
            saveState();
            // En mode hybride, la file de synchronisation détecte la disparition de l'ID
            // et supprime la ligne distante appartenant à cet utilisateur.
            renderTrash(); renderHome(); showToast('Suppression définitive effectuée');
        }

        function openTrip(id) {
            const match = state.trips.find(t => String(t.id) === String(id));
            if (!match || match.deletedAt) return showToast('Voyage introuvable');
            activeTripId = match.id;
            prepareTripDefaults(match);
            selectedExpenseParticipants = null;
            inspoSelectionMode = false; inspoSelected.clear();
            inspoFilter = 'all'; activeCategoryPill = 'ALL'; window.albaInspoCityFilter = '';
            document.getElementById('inspo-search').value = '';
            document.getElementById('budget-search').value = '';
            document.getElementById('budget-method-filter').value = 'all';
            document.getElementById('budget-history-currency').value = 'EUR';
            document.getElementById('exp-currency-toggle').textContent = 'EUR';
            document.getElementById('inspo-add-form').classList.add('hidden');
            document.getElementById('inspo-add-toggle').setAttribute('aria-expanded','false');
            setInspoFilterStateOnly('all');
            if (typeof closeOpenOverviewModules==='function') closeOpenOverviewModules();
            selectedDay = 1;
            isEurFirst = true;
            expCurrency = 'EUR';
            expenseCategoryFilter = null;
            document.getElementById('home-view').classList.add('hidden');
            document.getElementById('trip-workspace').classList.remove('hidden');
            switchTab('apercu');
            refreshTripUI();
            subscribeToTripChanges().catch(err=>console.warn('ALBA temps réel:',err));
            refreshTripGroupMode().then(() => loadTripVotes()).catch(err=>console.warn('ALBA groupe:',err));
            checkDueTripReminders();
            const openedTrip = getTrip();
            if (openedTrip && openedTrip._albaRole !== 'owner' && storageMode === 'hybrid' && albaUserId) {
                supabaseClient.rpc('mark_trip_viewed', { p_trip_id: openedTrip.id })
                    .then(({ error }) => { if (error) console.warn('Suivi de consultation ALBA:', error); })
                    .catch(error => console.warn('Suivi de consultation ALBA:', error));
            }
        }

        function exitTripToHome() {
            if (tripRealtimeChannel) { supabaseClient.removeChannel(tripRealtimeChannel); tripRealtimeChannel = null; }
            activeTripId = null;
            document.getElementById('trip-workspace').classList.add('hidden');
            document.getElementById('home-view').classList.remove('hidden');
            renderHome();
        }

        function openCreateTripModal() {
            document.getElementById('new-trip-start').value = '';
            document.getElementById('new-trip-end').value = '';
            const journeySel = document.getElementById('new-trip-journey-template');
            if (journeySel) journeySel.innerHTML = `<option value="">Voyage vierge</option>` + initialTrips.map(t => `<option value="${t.id}">${t.title} · ${t.destination}</option>`).join('');
            const sel = document.getElementById('new-trip-template');
            sel.innerHTML = `<option value="">Aucune (Liste vide)</option>` + state.templates.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
            document.getElementById('create-trip-modal').classList.remove('hidden');
        }

        function updateNewTripDuration() {
            const start = document.getElementById('new-trip-start').value; const end = document.getElementById('new-trip-end').value;
            if (start && end && end >= start) document.getElementById('new-trip-days').value = Math.floor((new Date(end+'T12:00:00')-new Date(start+'T12:00:00'))/86400000)+1;
        }

        function createNewTrip() {
            const title = document.getElementById('new-trip-title').value.trim();
            const rawDest = document.getElementById('new-trip-dest').value.trim();
            const startDate = document.getElementById('new-trip-start').value || '';
            const endDate = document.getElementById('new-trip-end').value || '';
            if (startDate && endDate && endDate < startDate) { showToast('La date de retour doit être après le départ'); return; }
            let duration = parseInt(document.getElementById('new-trip-days').value) || 7;
            if (startDate && endDate && endDate >= startDate) duration = Math.floor((new Date(endDate+'T12:00:00') - new Date(startDate+'T12:00:00')) / 86400000) + 1;
            const statusChoice = document.getElementById('new-trip-status').value;
            const currency = (document.getElementById('new-trip-curr').value.trim() || 'EUR').toUpperCase();
            const rate = Number(document.getElementById('new-trip-rate').value) || 1;
            const totalBudget = Number(document.getElementById('new-trip-budget').value);
            if(rate<=0||!Number.isFinite(rate)||totalBudget<0||!Number.isFinite(totalBudget))return showToast('Vérifie le budget et le taux de change');
            const tplId = document.getElementById('new-trip-template').value;

            if (!title) {
                showToast('Indique un nom de voyage');
                return;
            }

            const isDraft = statusChoice === 'draft' || !rawDest;
            const dest = rawDest || 'Destination à définir';

            let gearList = [];
            if (tplId) {
                const tpl = state.templates.find(t => t.id === tplId);
                if (tpl) {
                    gearList = tpl.items.map((item, idx) => ({
                        id: Date.now() + idx, bagId: 'bag-default', category: item.category, name: item.name, weight: item.weight, checked: false
                    }));
                }
            }

            const newTrip = {
                id: crypto.randomUUID(),
                title, destination: dest, startDate, endDate,
                countdown: statusChoice === 'past' ? 'Terminé' : (isDraft ? 'Brouillon' : 'Planifié'),
                duration,
                status: isDraft ? 'draft' : statusChoice,
                updated_at: new Date().toISOString(),
                currency, rate, totalBudget,
                companions: [],
                overviewOrder: ['flights', 'rentals', 'todos'],
                overviewNotes: '', itineraryNotes: '', bagageNotes: '', budgetNotes: '',
                tabChecklists: { itinerary: [], bagage: [], budget: [] },
                flights: [], rentals: [], todos: [], inspirations: [],
                daysMeta: Object.fromEntries(Array.from({length: Math.max(1, Math.min(duration, 60))}, (_, i) => [i+1, { title: `Jour ${i+1}${i===0 ? ' • Arrivée' : ''}`, date: startDate ? addDaysToISO(startDate, i) : `Jour ${i+1}` }])),
                itinerary: Object.fromEntries(Array.from({length: Math.max(1, Math.min(duration, 60))}, (_, i) => [i+1, []])),
                luggages: [{ id: 'bag-default', name: 'Valise Cabine', emptyWeight: 2.2, maxWeight: 10.0 }],
                gearList, expenses: []
            };

            const journeyTemplateId = document.getElementById('new-trip-journey-template')?.value || '';
            const journeyTemplate = initialTrips.find(t => t.id === journeyTemplateId);
            if (journeyTemplate) {
                const copiedTemplate = JSON.parse(JSON.stringify(journeyTemplate));
                Object.assign(newTrip, copiedTemplate, {
                    id: crypto.randomUUID(),
                    title,
                    destination: dest,
                    startDate,
                    endDate,
                    duration,
                    status: isDraft ? 'draft' : statusChoice,
                    countdown: statusChoice === 'past' ? 'Terminé' : (isDraft ? 'Brouillon' : 'Planifié'),
                    currency: copiedTemplate.currency || currency,
                    rate: copiedTemplate.rate || rate,
                    totalBudget: totalBudget !== 1000 ? totalBudget : (copiedTemplate.totalBudget || totalBudget),
                    updated_at: new Date().toISOString()
                });
                if (startDate && copiedTemplate.daysMeta) {
                    Object.keys(newTrip.daysMeta).forEach(key => {
                        if (newTrip.daysMeta[key]) newTrip.daysMeta[key].date = addDaysToISO(startDate, Number(key) - 1);
                    });
                }
            }

            state.trips.unshift(newTrip);
            saveState();
            closeModal('create-trip-modal');
            renderHome();
            openTrip(newTrip.id);
            showToast('Voyage créé');
        }

        // --- APPUI LONG SUR LE TITRE / SOUS-TITRE DU VOYAGE ---
        function openEditTripHeaderModal() {
            const trip = getTrip();
            if (!trip) return;
            document.getElementById('edit-header-title').value = trip.title;
            document.getElementById('edit-header-dest').value = trip.destination;
            document.getElementById('edit-header-countdown').value = trip.countdown || 'Planifié';
            document.getElementById('edit-header-duration').value = trip.duration || 7;
            document.getElementById('edit-header-start').value = trip.startDate || '';
            document.getElementById('edit-header-end').value = trip.endDate || '';
            document.getElementById('edit-trip-header-modal').classList.remove('hidden');
        }

        function saveEditedTripHeader() {
            const trip = getTrip();
            if (!trip) return;
            trip.title = document.getElementById('edit-header-title').value.trim() || trip.title;
            trip.destination = document.getElementById('edit-header-dest').value.trim() || 'Destination à définir';
            trip.countdown = document.getElementById('edit-header-countdown').value.trim() || 'Planifié';
            trip.startDate = document.getElementById('edit-header-start').value || '';
            trip.endDate = document.getElementById('edit-header-end').value || '';
            if (trip.startDate && trip.endDate && trip.endDate < trip.startDate) { showToast('La date de retour doit être après le départ'); return; }
            trip.duration = parseInt(document.getElementById('edit-header-duration').value) || trip.duration;
            if (trip.startDate && trip.endDate && trip.endDate >= trip.startDate) trip.duration = Math.floor((new Date(trip.endDate+'T12:00:00') - new Date(trip.startDate+'T12:00:00')) / 86400000) + 1;
            if (trip.startDate) syncTripDayDates(trip);
            if (trip.countdown.toLowerCase().includes('brouillon')) trip.status = 'draft';
            else if (trip.status === 'draft') trip.status = 'upcoming';
            saveState();
            closeModal('edit-trip-header-modal');
            refreshTripUI();
            showToast('En-tête mis à jour');
        }

        // --- RÉORDONNANCEMENT DES SECTIONS APERÇU (APPUI LONG & FLÈCHES) ---
        function applyOverviewSectionOrder() {
            const trip = getTrip();
            if (!trip) return;
            if (!trip.overviewOrder) trip.overviewOrder = ['flights', 'rentals', 'todos'];
            const container = document.getElementById('overview-sortable-sections');
            trip.overviewOrder.forEach(secId => {
                const el = container.querySelector(`[data-section-id="${secId}"]`);
                if (el) container.appendChild(el);
            });
        }

        function moveOverviewSection(secId, dir) {
            const trip = getTrip();
            if (!trip.overviewOrder) trip.overviewOrder = ['flights', 'rentals', 'todos'];
            const idx = trip.overviewOrder.indexOf(secId);
            const targetIdx = idx + dir;
            if (idx === -1 || targetIdx < 0 || targetIdx >= trip.overviewOrder.length) return;
            const tmp = trip.overviewOrder[idx];
            trip.overviewOrder[idx] = trip.overviewOrder[targetIdx];
            trip.overviewOrder[targetIdx] = tmp;
            saveState();
            applyOverviewSectionOrder();
            showToast('Ordre des sections mis à jour');
        }

        // --- NOTES & CHECKLISTS EN BAS D'ONGLETS (APERÇU, ITINÉRAIRE, BAGAGE, BUDGET) ---
        function saveTabExtraNote(field, val) {
            const trip = getTrip();
            if (!trip) return;
            trip[field] = val;
            saveState();
        }

        function addTabChecklistItem(tabKey) {
            const trip = getTrip();
            if (!trip.tabChecklists) trip.tabChecklists = { itinerary: [], bagage: [], budget: [] };
            if (!trip.tabChecklists[tabKey]) trip.tabChecklists[tabKey] = [];
            const input = document.getElementById(`new-${tabKey}-check-input`);
            const text = input.value.trim();
            if (!text) return;
            trip.tabChecklists[tabKey].push({ id: Date.now(), text, done: false });
            input.value = '';
            saveState();
            renderTabChecklists();
        }

        function toggleTabChecklistItem(tabKey, itemId) {
            const trip = getTrip();
            const item = trip.tabChecklists?.[tabKey]?.find(x => x.id === itemId);
            if (item) item.done = !item.done;
            saveState();
            renderTabChecklists();
        }

        function deleteTabChecklistItem(tabKey, itemId) {
            const trip = getTrip();
            if (!trip.tabChecklists?.[tabKey]) return;
            trip.tabChecklists[tabKey] = trip.tabChecklists[tabKey].filter(x => x.id !== itemId);
            saveState();
            renderTabChecklists();
        }

        function renderTabChecklists() {
            const trip = getTrip();
            if (!trip) return;
            if (!trip.tabChecklists) trip.tabChecklists = { itinerary: [], bagage: [], budget: [] };

            document.getElementById('overview-practical-notes').value = trip.overviewNotes || '';
            document.getElementById('itinerary-extra-notes').value = trip.itineraryNotes || '';
            document.getElementById('bagage-extra-notes').value = trip.bagageNotes || '';
            document.getElementById('budget-extra-notes').value = trip.budgetNotes || '';

            ['itinerary', 'bagage', 'budget'].forEach(tabKey => {
                const container = document.getElementById(`${tabKey}-checklist-items`);
                const items = trip.tabChecklists[tabKey] || [];
                container.innerHTML = items.map(item => `
                    <div class="flex items-center justify-between py-1 px-2 bg-stoneBg rounded-lg">
                        <label class="flex items-center gap-2 cursor-pointer flex-1">
                            <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleTabChecklistItem('${tabKey}', ${item.id})" class="w-3.5 h-3.5 accent-zinc-900 rounded">
                            <span class="text-xs ${item.done ? 'text-muted line-through' : 'text-ink'}">${item.text}</span>
                        </label>
                        <button onclick="deleteTabChecklistItem('${tabKey}', ${item.id})" class="text-muted hover:text-red-500"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
                    </div>
                `).join('');
            });
            lucide.createIcons();
        }

        // --- REFRESH ACTIVE TRIP ---
        function prepareTripDefaults(trip) {
            // Add only missing fields for legacy imports; do not replace existing values or IDs.
            for (const key of ['flights','rentals','reservations','todos','companions','inspirations','expenses','gearList','luggages','settlements','inspirationCities']) {
                if (trip[key] == null) trip[key] = [];
            }
            if (!trip.itinerary) trip.itinerary = {};
            if (!trip.daysMeta || !Object.keys(trip.daysMeta).length) trip.daysMeta = {1:{title:'Jour 1',date:''}};
            if (trip.duration == null) trip.duration = Object.keys(trip.daysMeta).length;
            if (trip.currency == null) trip.currency = 'EUR';
            if (!Number.isFinite(Number(trip.rate)) || Number(trip.rate)<=0) trip.rate = 1;
            if (trip.totalBudget == null || !Number.isFinite(albaMoney(trip.totalBudget))) {
                const legacy = [trip.budgetTotal,trip.plannedBudget,typeof trip.budget==='object'?trip.budget?.total:trip.budget].find(v=>v!=null&&Number.isFinite(albaMoney(v)));
                trip.totalBudget = legacy==null?0:albaMoney(legacy);
            }
            if (!trip.daysMeta[selectedDay]) selectedDay = Number(Object.keys(trip.daysMeta)[0]) || 1;
        }
        function refreshTripUI() {
            const trip = getTrip();
            if (!trip) return;
            prepareTripDefaults(trip);
            if (!trip.flights) trip.flights = [];
            if (!trip.rentals) trip.rentals = [];
            if (!trip.reservations) trip.reservations = [];
            if (!trip.todos) trip.todos = [];
            if (!trip.luggages || !trip.luggages.length) {
                trip.luggages = [{ id: 'bag-1', name: 'Valise Cabine', emptyWeight: 2.2, maxWeight: 10.0 }];
            }

            updateTripCountdown(trip);
            document.getElementById('trip-duration-label').textContent = pluralize(trip.duration || 1, 'jour');
            document.getElementById('trip-title-display').textContent = trip.title;
            document.getElementById('trip-subtitle-display').textContent = trip.destination;

            const compLabel = trip.companions.length ? `Avec ${trip.companions.join(', ')}` : 'Solo';
            document.getElementById('companions-label').textContent = trip._albaRole === 'owner' ? compLabel : `${compLabel} · ${trip._albaRole === 'viewer' ? 'Lecture' : 'Partagé'}`;

            document.getElementById('curr-rate-label').textContent = `1 EUR ≈ ${trip.rate} ${trip.currency}`;
            document.getElementById('curr-label-1').textContent = isEurFirst ? 'EUR (€)' : trip.currency;
            document.getElementById('curr-label-2').textContent = isEurFirst ? trip.currency : 'EUR (€)';
            convertCurrency(1);

            applyOverviewSectionOrder();
            renderFlights();
            renderRentals();
            renderReservations();
            renderTodos();
            renderInspirations();
            renderDaySelector();
            renderItinerary();
            renderGear();
            renderBudget();
            renderTabChecklists();
            if (!document.getElementById('itinerary-map-wrapper').classList.contains('hidden')) {
                refreshItineraryMap();
            }
            lucide.createIcons();
            applyTripPermissions();
        }

        function applyTripPermissions() {
            const trip = getTrip();
            const readOnly = trip?._albaRole === 'viewer';
            const viewport = document.getElementById('app-viewport');
            if (viewport) viewport.querySelectorAll('button, input, select, textarea').forEach(el => {
                const reading = el.matches('[onclick^="switchTab"],[onclick^="selectDay"],[onclick^="setInspoFilter"],[onclick^="setCategoryPill"],[onclick^="filterInspirationsByCity"],[onclick^="toggleItineraryMap"],[onclick^="toggleExpenseCategoryFilter"],[onclick^="setBudgetChartMode"],[onclick^="clearExpenseCategoryFilter"],#budget-history-currency,#budget-method-filter,#exp-sort-select,#inspo-search,#budget-search,[data-alba-action],[data-alba-add],[onclick^="openDepartureMode"],[onclick^="exportTripPdf"],[onclick^="toggleAccordion"]');
                if (readOnly && !reading) { if(!el.disabled)el.dataset.albaPermissionDisabled='1'; el.disabled=true; el.classList.add('opacity-50'); } else if(el.dataset.albaPermissionDisabled){el.disabled=false;el.classList.remove('opacity-50');delete el.dataset.albaPermissionDisabled;}
            });
            const companions = document.getElementById('companions-pill');
            const share = document.getElementById('trip-share-btn');
            if (companions) companions.disabled = readOnly;
            if (share) share.disabled = readOnly;
            const header = document.getElementById('trip-header-editable');
            if (header) header.style.pointerEvents = readOnly ? 'none' : '';
        }

        function switchTab(tabName) {
            document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
            document.getElementById(`tab-${tabName}`).classList.remove('hidden');
            document.querySelectorAll('.nav-btn').forEach(btn => {
                if (btn.dataset.tab === tabName) {
                    btn.classList.remove('text-muted');
                    btn.classList.add('text-sand');
                } else {
                    btn.classList.add('text-muted');
                    btn.classList.remove('text-sand');
                }
            });
            document.getElementById('app-viewport').scrollTop = 0;
            if (tabName === 'apercu') renderTripReadiness();
            if (tabName === 'budget') renderBudget();
            if (tabName === 'inspirations') renderInspirations();
            if (tabName === 'itineraire') { renderDaySelector(); renderItinerary(); }
            document.querySelectorAll('.nav-btn').forEach(btn => {
                const active = btn.dataset.tab === tabName;
                btn.classList.toggle('active', active);
                btn.setAttribute('aria-current', active ? 'page' : 'false');
            });
            document.querySelector('.alba-trip-topbar')?.classList.remove('alba-scroll-hidden');
            lucide.createIcons();
        }

        // --- VOLS (AUTO-FILL, VUE DÉTAILLÉE CENTRALISÉE & ÉDITION) ---
        function openFlightModal(flightId = null) {
            const trip = getTrip();
            editingFlightId = flightId;
            pendingFlightDocUrl = null;

            if (flightId) {
                const f = trip.flights.find(x => x.id === flightId);
                document.getElementById('flight-modal-heading').textContent = 'Modifier le vol';
                document.getElementById('fl-number').value = f.number || '';
                document.getElementById('fl-airline').value = f.airline || '';
                document.getElementById('fl-dep-date').value = f.depDate || '';
                document.getElementById('fl-dep-time').value = f.depTime || '10:00';
                document.getElementById('fl-dep-iata').value = f.depIata || '';
                document.getElementById('fl-dep-city').value = f.depCity || '';
                document.getElementById('fl-arr-date').value = f.arrDate || '';
                document.getElementById('fl-arr-time').value = f.arrTime || '13:30';
                document.getElementById('fl-arr-iata').value = f.arrIata || '';
                document.getElementById('fl-arr-city').value = f.arrCity || '';
                document.getElementById('fl-terminal').value = f.terminal || '';
                document.getElementById('fl-gate').value = f.gate || '';
                document.getElementById('fl-seat').value = f.seat || '';
                document.getElementById('fl-baggage').value = f.baggage || '';
                document.getElementById('fl-pnr').value = f.pnr || '';
                document.getElementById('fl-cost').value = f.costEur || '';
                document.getElementById('fl-notes').value = f.notes || '';
                pendingFlightDocUrl = f.image || null;
                document.getElementById('fl-doc-label').textContent = f.image ? 'Billet / QR déjà joint ✓' : "Joindre carte d'embarquement / QR (Hors-ligne)";
            } else {
                document.getElementById('flight-modal-heading').textContent = 'Ajouter un vol';
                ['fl-number', 'fl-airline', 'fl-dep-date', 'fl-dep-iata', 'fl-dep-city', 'fl-arr-date', 'fl-arr-iata', 'fl-arr-city', 'fl-terminal', 'fl-gate', 'fl-seat', 'fl-baggage', 'fl-pnr', 'fl-cost', 'fl-notes'].forEach(id => {
                    document.getElementById(id).value = '';
                });
                document.getElementById('fl-dep-time').value = '10:00';
                document.getElementById('fl-arr-time').value = '13:30';
                document.getElementById('fl-doc-label').textContent = "Joindre carte d'embarquement / QR (Hors-ligne)";
            }
            document.getElementById('flight-modal').classList.remove('hidden');
        }

        function autoFillAirportName(side) {
            const iata = document.getElementById(side === 'dep' ? 'fl-dep-iata' : 'fl-arr-iata').value.trim().toUpperCase();
            if (AIRPORTS_DB[iata]) {
                document.getElementById(side === 'dep' ? 'fl-dep-city' : 'fl-arr-city').value = AIRPORTS_DB[iata];
            }
        }

        function autoFillFlightInfo(silent = false) {
            const rawNum = document.getElementById('fl-number').value.trim().toUpperCase();
            const cleanNum = rawNum.replace(/\s+/g, '');
            if (!cleanNum) return;
            const prefix = cleanNum.match(/^[A-Z0-9]{2}/)?.[0];
            const detectedAirline = AIRLINE_PREFIXES[prefix];
            if (detectedAirline) {
                document.getElementById('fl-airline').value = detectedAirline;
                if (!silent) showToast(`${detectedAirline} identifiée. Les horaires et aéroports doivent être confirmés avec le billet.`);
            } else if (!silent) {
                showToast('Compagnie non reconnue : complète les informations depuis ton billet.');
            }
        }

        function searchFlightOnline() {
            const number = document.getElementById('fl-number').value.trim().toUpperCase();
            if (!number) { showToast('Saisis d’abord un numéro de vol'); return; }
            const date = document.getElementById('fl-dep-date').value.trim();
            const query = [number, date, 'flight status schedule'].filter(Boolean).join(' ');
            window.open('https://www.google.com/search?q=' + encodeURIComponent(query), '_blank', 'noopener,noreferrer');
        }

        function handleFlightDocUpload(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function(e) {
                pendingFlightDocUrl = e.target.result;
                document.getElementById('fl-doc-label').textContent = 'Billet / QR joint ✓';
            };
            reader.readAsDataURL(file);
        }

        function saveFlight() {
            const trip = getTrip();
            const number = document.getElementById('fl-number').value.trim().toUpperCase() || 'VOL';
            const airline = document.getElementById('fl-airline').value.trim() || 'Compagnie';
            const depDate = document.getElementById('fl-dep-date').value.trim() || 'Départ';
            const depTime = document.getElementById('fl-dep-time').value || '10:00';
            const depIata = document.getElementById('fl-dep-iata').value.trim().toUpperCase() || 'DEP';
            const depCity = document.getElementById('fl-dep-city').value.trim() || AIRPORTS_DB[depIata] || depIata;
            const arrDate = document.getElementById('fl-arr-date').value.trim() || depDate;
            const arrTime = document.getElementById('fl-arr-time').value || '14:00';
            const arrIata = document.getElementById('fl-arr-iata').value.trim().toUpperCase() || 'ARR';
            const arrCity = document.getElementById('fl-arr-city').value.trim() || AIRPORTS_DB[arrIata] || arrIata;
            const terminal = document.getElementById('fl-terminal').value.trim();
            const gate = document.getElementById('fl-gate').value.trim();
            const seat = document.getElementById('fl-seat').value.trim();
            const baggage = document.getElementById('fl-baggage').value.trim();
            const pnr = document.getElementById('fl-pnr').value.trim().toUpperCase();
            const costEur = parseFloat(document.getElementById('fl-cost').value) || 0;
            const notes = document.getElementById('fl-notes').value.trim();

            const flightObj = {
                id: editingFlightId || Date.now(),
                number, airline, depDate, depTime, depIata, depCity,
                arrDate, arrTime, arrIata, arrCity, terminal, gate, seat, baggage, pnr, costEur, notes, image: pendingFlightDocUrl
            };

            if (editingFlightId) {
                const idx = trip.flights.findIndex(f => f.id === editingFlightId);
                if (idx !== -1) trip.flights[idx] = flightObj;
                showToast('Vol mis à jour');
            } else {
                trip.flights.push(flightObj);
                if (costEur > 0) {
                    trip.expenses.unshift({
                        id: Date.now() + 1, label: `Vol ${number} (${depIata} → ${arrIata})`,
                        amountEur: costEur, category: 'Vols', day: 'Jour 1', paidBy: 'Moi', method: 'CB', createdAt: Date.now()
                    });
                }
                showToast('Vol enregistré');
            }

            editingFlightId = null;
            closeModal('flight-modal');
            saveState();
            refreshTripUI();
        }

        function deleteFlight(id) {
            const trip = getTrip();
            trip.flights = trip.flights.filter(f => f.id !== id);
            saveState();
            closeModal('item-detail-modal');
            renderFlights();
        }

        // VUE DÉTAILLÉE CENTRALISÉE AU CLIC SUR UN VOL
        function openFlightDetailModal(flightId) {
            const trip = getTrip();
            const f = trip.flights.find(x => x.id === flightId);
            if (!f) return;
            document.getElementById('detail-modal-badge').textContent = `${f.airline} • ${f.number}`;
            document.getElementById('detail-modal-title').textContent = `${f.depCity} → ${f.arrCity}`;
            document.getElementById('detail-modal-content').innerHTML = `
                <div class="bg-stoneBg p-4 rounded-2xl border border-borderSubtle flex items-center justify-between">
                    <div>
                        <span class="text-[10px] font-bold uppercase text-muted">Départ • ${f.depDate}</span>
                        <p class="text-xl font-bold text-ink">${f.depIata} <span class="text-sm font-semibold text-sand">${f.depTime}</span></p>
                        <p class="text-xs text-muted">${f.depCity}</p>
                    </div>
                    <i data-lucide="plane" class="w-5 h-5 text-sand"></i>
                    <div class="text-right">
                        <span class="text-[10px] font-bold uppercase text-muted">Arrivée • ${f.arrDate}</span>
                        <p class="text-xl font-bold text-ink">${f.arrIata} <span class="text-sm font-semibold text-sand">${f.arrTime}</span></p>
                        <p class="text-xs text-muted">${f.arrCity}</p>
                    </div>
                </div>
                <div class="grid grid-cols-4 gap-2 text-center">
                    <div class="bg-stoneBg p-2.5 rounded-xl border border-borderSubtle">
                        <span class="text-[9px] uppercase text-muted block">Confirmation</span>
                        <span class="text-xs font-bold text-ink">${f.pnr || '—'}</span>
                    </div>
                    <div class="bg-stoneBg p-2.5 rounded-xl border border-borderSubtle">
                        <span class="text-[9px] uppercase text-muted block">Terminal</span>
                        <span class="text-xs font-bold text-ink">${f.terminal || '—'}</span>
                    </div>
                    <div class="bg-stoneBg p-2.5 rounded-xl border border-borderSubtle">
                        <span class="text-[9px] uppercase text-muted block">Porte</span>
                        <span class="text-xs font-bold text-ink">${f.gate || '—'}</span>
                    </div>
                    <div class="bg-stoneBg p-2.5 rounded-xl border border-borderSubtle">
                        <span class="text-[9px] uppercase text-muted block">Siège</span>
                        <span class="text-xs font-bold text-sand">${f.seat || '—'}</span>
                    </div>
                </div>
                <div class="bg-stoneBg p-3 rounded-xl border border-borderSubtle space-y-1.5 text-xs">
                    <div class="flex justify-between"><span class="text-muted">Bagages inclus :</span><strong class="text-ink">${f.baggage || 'Standard Cabine'}</strong></div>
                    <div class="flex justify-between"><span class="text-muted">Coût rattaché au budget :</span><strong class="text-ink">${(f.costEur || 0).toFixed(2)} €</strong></div>
                    ${f.notes ? `<div class="pt-1 border-t border-borderSubtle text-muted">${f.notes}</div>` : ''}
                </div>
                ${f.image ? `
                    <button onclick="closeModal('item-detail-modal'); openQrViewer('Carte d’embarquement • ${f.number}', '${f.image}', 'Siège ${f.seat || ''} • Porte ${f.gate || ''}')" class="w-full bg-sand text-white text-xs font-semibold py-3 rounded-xl flex items-center justify-center gap-2 shadow-xs">
                        <i data-lucide="qr-code" class="w-4 h-4"></i> Afficher QR / Carte d'embarquement plein écran
                    </button>
                ` : ''}
            `;
            document.getElementById('detail-modal-actions').innerHTML = `
                <button onclick="closeModal('item-detail-modal'); openFlightModal(${f.id})" class="bg-ink text-white text-xs font-semibold py-2.5 rounded-xl">Modifier les infos</button>
                <button onclick="deleteFlight(${f.id})" class="bg-red-50 text-red-600 text-xs font-semibold py-2.5 rounded-xl">Supprimer ce vol</button>
            `;
            document.getElementById('item-detail-modal').classList.remove('hidden');
            lucide.createIcons();
        }

        function renderFlights() {
            const trip = getTrip();
            document.getElementById('flights-count-badge').textContent = `(${trip.flights.length})`;
            const container = document.getElementById('flights-list');
            if (!trip.flights.length) {
                container.innerHTML = `<p class="text-[11px] text-muted text-center py-1">Aucun vol enregistré.</p>`;
                return;
            }
            container.innerHTML = trip.flights.map(f => `
                <div onclick="openFlightDetailModal(${f.id})" class="bg-stoneBg hover:border-sand/50 cursor-pointer rounded-2xl p-3.5 border border-borderSubtle space-y-2 active:scale-[0.99] transition">
                    <div class="flex items-center justify-between">
                        <span class="text-[10px] font-bold uppercase tracking-wider text-sand">${f.airline} • ${f.number}</span>
                        <div class="flex items-center gap-1.5">
                            ${f.seat ? `<span class="text-[10px] font-semibold bg-white px-1.5 py-0.5 rounded border border-borderSubtle">Siège ${f.seat}</span>` : ''}
                            ${f.costEur > 0 ? `<span class="text-[11px] font-bold bg-white px-2 py-0.5 rounded-md border border-borderSubtle text-ink">${f.costEur.toFixed(0)} €</span>` : ''}
                        </div>
                    </div>
                    <div class="flex items-center justify-between">
                        <div>
                            <p class="text-base font-bold text-ink">${f.depIata} <span class="text-xs font-normal text-muted">${f.depTime}</span></p>
                            <p class="text-[11px] text-muted">${f.depCity} • ${f.depDate}</p>
                        </div>
                        <i data-lucide="plane" class="w-4 h-4 text-sand"></i>
                        <div class="text-right">
                            <p class="text-base font-bold text-ink">${f.arrIata} <span class="text-xs font-normal text-muted">${f.arrTime}</span></p>
                            <p class="text-[11px] text-muted">${f.arrCity} • ${f.arrDate}</p>
                        </div>
                    </div>
                    <div class="pt-1.5 border-t border-borderSubtle/60 flex items-center justify-between text-[10px] text-muted">
                        <span>${f.pnr ? `PNR: <strong class="text-ink">${f.pnr}</strong>` : 'Touche pour voir les détails (Terminal, Porte, Bagages)'}</span>
                        <span class="text-sand font-semibold flex items-center gap-0.5">Détails <i data-lucide="chevron-right" class="w-3 h-3"></i></span>
                    </div>
                </div>
            `).join('');
            lucide.createIcons();
        }

        // --- LOCATION VOITURE / SCOOTER (AVEC VUE DÉTAILLÉE & CONTACT D'URGENCE) ---
        function openRentalModal(rentalId = null) {
            const trip = getTrip();
            editingRentalId = rentalId;
            if (rentalId) {
                const r = trip.rentals.find(x => x.id === rentalId);
                document.getElementById('rental-modal-heading').textContent = 'Modifier la location';
                document.getElementById('rt-agency').value = r.agency || '';
                document.getElementById('rt-vehicle').value = r.vehicle || '';
                document.getElementById('rt-pickup').value = r.pickup || '';
                document.getElementById('rt-dropoff').value = r.dropoff || '';
                document.getElementById('rt-pnr').value = r.pnr || '';
                document.getElementById('rt-cost').value = r.costEur || '';
                document.getElementById('rt-contact').value = r.contact || '';
                document.getElementById('rt-notes').value = r.notes || '';
            } else {
                document.getElementById('rental-modal-heading').textContent = 'Location voiture / scooter';
                ['rt-agency', 'rt-vehicle', 'rt-pickup', 'rt-dropoff', 'rt-pnr', 'rt-cost', 'rt-contact', 'rt-notes'].forEach(id => document.getElementById(id).value = '');
            }
            document.getElementById('rental-modal').classList.remove('hidden');
        }

        function saveRental() {
            const trip = getTrip();
            const agency = document.getElementById('rt-agency').value.trim() || 'Location';
            const vehicle = document.getElementById('rt-vehicle').value.trim() || 'Véhicule';
            const pickup = document.getElementById('rt-pickup').value.trim();
            const dropoff = document.getElementById('rt-dropoff').value.trim();
            const pnr = document.getElementById('rt-pnr').value.trim().toUpperCase();
            const costEur = parseFloat(document.getElementById('rt-cost').value) || 0;
            const contact = document.getElementById('rt-contact').value.trim();
            const notes = document.getElementById('rt-notes').value.trim();

            const obj = { id: editingRentalId || Date.now(), agency, vehicle, pickup, dropoff, pnr, costEur, contact, notes };
            if (editingRentalId) {
                const idx = trip.rentals.findIndex(r => r.id === editingRentalId);
                if (idx !== -1) trip.rentals[idx] = obj;
                showToast('Location mise à jour');
            } else {
                trip.rentals.push(obj);
                if (costEur > 0) {
                    trip.expenses.unshift({
                        id: Date.now() + 1, label: `${vehicle} (${agency})`,
                        amountEur: costEur, category: 'Location de voiture', day: 'Jour 1', paidBy: 'Moi', method: 'CB', createdAt: Date.now()
                    });
                }
                showToast('Location enregistrée');
            }
            editingRentalId = null;
            closeModal('rental-modal');
            saveState();
            refreshTripUI();
        }

        function deleteRental(id) {
            const trip = getTrip();
            trip.rentals = trip.rentals.filter(r => r.id !== id);
            saveState();
            closeModal('item-detail-modal');
            renderRentals();
        }

        function openRentalDetailModal(rentalId) {
            const trip = getTrip();
            const r = trip.rentals.find(x => x.id === rentalId);
            if (!r) return;
            document.getElementById('detail-modal-badge').textContent = r.agency;
            document.getElementById('detail-modal-title').textContent = r.vehicle;
            document.getElementById('detail-modal-content').innerHTML = `
                <div class="bg-stoneBg p-3.5 rounded-2xl border border-borderSubtle space-y-2 text-xs">
                    <div><span class="text-[10px] font-bold uppercase text-muted block">Prise en charge</span><p class="font-semibold text-ink">${r.pickup || 'Non renseigné'}</p></div>
                    <div class="pt-2 border-t border-borderSubtle"><span class="text-[10px] font-bold uppercase text-muted block">Restitution</span><p class="font-semibold text-ink">${r.dropoff || 'Non renseigné'}</p></div>
                </div>
                <div class="bg-stoneBg p-3.5 rounded-2xl border border-borderSubtle space-y-1.5 text-xs">
                    <div class="flex justify-between"><span class="text-muted">N° de réservation :</span><strong class="text-ink">${r.pnr || '—'}</strong></div>
                    <div class="flex justify-between"><span class="text-muted">Contact d'urgence agence :</span><strong class="text-sand">${r.contact || 'Non renseigné'}</strong></div>
                    <div class="flex justify-between"><span class="text-muted">Coût rattaché au budget :</span><strong class="text-ink">${(r.costEur || 0).toFixed(2)} €</strong></div>
                    ${r.notes ? `<div class="pt-1.5 border-t border-borderSubtle text-muted">${r.notes}</div>` : ''}
                </div>
            `;
            document.getElementById('detail-modal-actions').innerHTML = `
                <button onclick="closeModal('item-detail-modal'); openRentalModal(${r.id})" class="bg-ink text-white text-xs font-semibold py-2.5 rounded-xl">Modifier</button>
                <button onclick="deleteRental(${r.id})" class="bg-red-50 text-red-600 text-xs font-semibold py-2.5 rounded-xl">Supprimer</button>
            `;
            document.getElementById('item-detail-modal').classList.remove('hidden');
            lucide.createIcons();
        }

        function renderRentals() {
            const trip = getTrip();
            document.getElementById('rentals-count-badge').textContent = `(${trip.rentals.length})`;
            const container = document.getElementById('rentals-list');
            if (!trip.rentals.length) {
                container.innerHTML = `<p class="text-[11px] text-muted text-center py-1">Aucune location enregistrée.</p>`;
                return;
            }
            container.innerHTML = trip.rentals.map(r => `
                <div onclick="openRentalDetailModal(${r.id})" class="bg-stoneBg hover:border-sand/50 cursor-pointer rounded-2xl p-3.5 border border-borderSubtle space-y-1.5 active:scale-[0.99] transition">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-ink">${r.vehicle} • ${r.agency}</span>
                        ${r.costEur > 0 ? `<span class="text-[11px] font-bold bg-white px-2 py-0.5 rounded-md border border-borderSubtle">${r.costEur.toFixed(0)} €</span>` : ''}
                    </div>
                    ${r.pickup ? `<p class="text-[11px] text-muted">Prise : ${r.pickup}</p>` : ''}
                    <div class="pt-1 border-t border-borderSubtle/60 flex items-center justify-between text-[10px] text-muted">
                        <span>${r.contact ? `Urgence : ${r.contact}` : `Réf : ${r.pnr || '—'}`}</span>
                        <span class="text-sand font-semibold flex items-center gap-0.5">Détails <i data-lucide="chevron-right" class="w-3 h-3"></i></span>
                    </div>
                </div>
            `).join('');
            lucide.createIcons();
        }

        // --- CENTRE DE RÉSERVATIONS (HÉBERGEMENTS, TRAINS, ACTIVITÉS...) ---
        function openReservationModal(id = null) {
            window.albaReservationLinkedStepId = null;
            const trip = getTrip(); if (!trip) return;
            editingReservationId = id;
            const r = id ? (trip.reservations || []).find(x => x.id === id) : null;
            document.getElementById('reservation-modal-title').textContent = r ? 'Modifier la réservation' : 'Ajouter une réservation';
            document.getElementById('res-type').value = r?.type || 'Hébergement';
            document.getElementById('res-name').value = r?.name || '';
            document.getElementById('res-date').value = r?.date || '';
            document.getElementById('res-time').value = r?.time || '';
            document.getElementById('res-location').value = r?.location || '';
            document.getElementById('res-reference').value = r?.reference || '';
            document.getElementById('res-price').value = r?.price ?? '';
            document.getElementById('res-url').value = r?.url || '';
            document.getElementById('res-notes').value = r?.notes || '';
            document.getElementById('reservation-modal').classList.remove('hidden');
            lucide.createIcons();
        }
        function saveReservation() {
            const trip = getTrip(); if (!trip) return;
            const name = document.getElementById('res-name').value.trim();
            if (!name) return showToast('Ajoute le nom de la réservation');
            if (!trip.reservations) trip.reservations = [];
            const record = { id: editingReservationId || crypto.randomUUID(), type: document.getElementById('res-type').value, name, date: document.getElementById('res-date').value, time: document.getElementById('res-time').value, location: document.getElementById('res-location').value.trim(), reference: document.getElementById('res-reference').value.trim(), price: Number(document.getElementById('res-price').value) || 0, url: document.getElementById('res-url').value.trim(), notes: document.getElementById('res-notes').value.trim(), linkedStepId: window.albaReservationLinkedStepId || null };
            const index = trip.reservations.findIndex(x => x.id === editingReservationId);
            if (index >= 0) trip.reservations[index] = record; else trip.reservations.push(record);
            window.albaReservationLinkedStepId = null;
            saveState(); renderReservations(); closeModal('reservation-modal'); showToast('Réservation enregistrée');
        }
        function renderReservations() {
            const trip = getTrip(); const el = document.getElementById('reservations-list'); if (!trip || !el) return;
            const rows = trip.reservations || [];
            el.innerHTML = rows.length ? rows.slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(r => `<div class="bg-stoneBg border border-borderSubtle rounded-xl p-3 flex items-start justify-between gap-2"><button onclick="openReservationModal('${r.id}')" class="text-left flex-1 min-w-0"><p class="text-[11px] font-bold text-ink">${r.name}</p><p class="text-[10px] text-muted">${r.type}${r.date ? ' • '+new Date(r.date+'T12:00:00').toLocaleDateString('fr-FR') : ''}${r.time ? ' • '+r.time : ''}</p>${r.location ? `<p class="text-[10px] text-muted truncate">${r.location}</p>` : ''}<p class="text-[10px] text-sand">${r.reference ? 'Réf. '+r.reference+' • ' : ''}${r.price ? r.price.toFixed(2)+' €' : ''}</p></button><button onclick="deleteReservation('${r.id}')" class="p-1.5 text-muted hover:text-red-500" aria-label="Supprimer"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button></div>`).join('') : '<p class="text-[10px] text-muted text-center py-2">Aucune réservation ajoutée ici pour le moment.</p>';
            lucide.createIcons();
        }
        function deleteReservation(id) {
            const trip = getTrip(); if (!trip) return;
            if (!window.confirm('Supprimer cette réservation ?')) return;
            trip.reservations = (trip.reservations || []).filter(r => r.id !== id); saveState(); renderReservations();
        }

        // --- THINGS TO DO & BUY ---
        function addTodoItem(type) {
            const trip = getTrip();
            const input = document.getElementById(type === 'todo' ? 'new-todo-input' : 'new-buy-input');
            const text = input.value.trim();
            if (!text) return;
            trip.todos.push({ id: Date.now(), type, text, done: false });
            input.value = '';
            saveState();
            renderTodos();
        }

        function toggleTodo(id) {
            const trip = getTrip();
            const t = trip.todos.find(x => x.id === id);
            if (t) t.done = !t.done;
            saveState();
            renderTodos();
        }

        function deleteTodo(id) {
            const trip = getTrip();
            trip.todos = trip.todos.filter(x => x.id !== id);
            saveState();
            renderTodos();
        }

        function renderTodos() {
            const trip = getTrip();
            const pending = trip.todos.filter(t => !t.done).length;
            document.getElementById('todos-count-badge').textContent = `(${pluralize(pending, 'restant')})`;

            const renderList = (type, elId) => {
                const items = trip.todos.filter(t => t.type === type);
                document.getElementById(elId).innerHTML = items.map(item => `
                    <div class="flex items-center justify-between py-1">
                        <label class="flex items-center gap-2.5 cursor-pointer flex-1">
                            <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleTodo(${item.id})" class="w-4 h-4 accent-zinc-900 rounded">
                            <span class="text-xs ${item.done ? 'text-muted line-through' : 'text-ink font-medium'}">${item.text}</span>
                        </label>
                        <button onclick="deleteTodo(${item.id})" class="text-muted hover:text-red-500 pl-2"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
                    </div>
                `).join('');
            };

            renderList('todo', 'todo-items-list');
            renderList('buy', 'buy-items-list');
            lucide.createIcons();
        }

        // --- CURRENCY ---
        function convertCurrency(source) {
            const trip = getTrip();
            if (!trip) return;
            const i1 = document.getElementById('curr-input-1');
            const i2 = document.getElementById('curr-input-2');
            if (source === 1) {
                const v = parseFloat(i1.value) || 0;
                i2.value = isEurFirst ? (v * trip.rate).toFixed(2) : (v / trip.rate).toFixed(2);
            } else {
                const v = parseFloat(i2.value) || 0;
                i1.value = isEurFirst ? (v / trip.rate).toFixed(2) : (v * trip.rate).toFixed(2);
            }
        }

        function swapCurrencies() {
            const trip = getTrip();
            isEurFirst = !isEurFirst;
            document.getElementById('curr-label-1').textContent = isEurFirst ? 'EUR (€)' : trip.currency;
            document.getElementById('curr-label-2').textContent = isEurFirst ? trip.currency : 'EUR (€)';
            const tmp = document.getElementById('curr-input-1').value;
            document.getElementById('curr-input-1').value = document.getElementById('curr-input-2').value;
            document.getElementById('curr-input-2').value = tmp;
        }

        function openCurrencyEditModal() {
            const trip=getTrip();if(!trip)return;
            const rates=albaRates(trip);
            document.getElementById('edit-curr-code').value=trip.currency;
            document.getElementById('edit-curr-rate').value=rates.official;
            document.getElementById('edit-curr-rate-parallel').value=rates.parallel??'';
            document.getElementById('edit-curr-rate-mode').value=rates.mode;
            document.getElementById('edit-curr-budget').value=albaBudgetTotals(trip).total;
            document.getElementById('currency-modal').classList.remove('hidden');
        }

        function albaMoney(value) {
            if(value===null||value===undefined||String(value).trim()==='')return NaN;
            if(typeof value==='number')return Number.isFinite(value)?value:NaN;
            const raw=String(value).trim().replace(/[\s\u00a0\u202f€]/g,'').replace(/EUR$/i,'');
            const normalized=raw.includes(',')&&raw.includes('.')?(raw.lastIndexOf(',')>raw.lastIndexOf('.')?raw.replace(/\./g,'').replace(',','.'):raw.replace(/,/g,'')):raw.replace(',','.');
            return /^[-+]?\d+(?:\.\d+)?$/.test(normalized)?Number(normalized):NaN;
        }
        function albaRates(trip=getTrip()){
            const official=albaMoney(trip?.exchangeRates?.official);
            const parallel=albaMoney(trip?.exchangeRates?.parallel);
            const fallback=albaMoney(trip?.rate);
            const out={official:Number.isFinite(official)&&official>0?official:Number.isFinite(fallback)&&fallback>0?fallback:1,parallel:Number.isFinite(parallel)&&parallel>0?parallel:null,mode:trip?.exchangeRateMode==='parallel'&&parallel>0?'parallel':'official'};
            if(trip?.currency==='EUR')return {official:1,parallel:null,mode:'official'};
            return out;
        }
        function albaBudgetTotals(trip=getTrip()){
            const raw=albaMoney(trip?.totalBudget);
            const totalCents=Number.isFinite(raw)?Math.max(0,Math.round(raw*100)):0;
            const expenses=Array.isArray(trip?.expenses)?trip.expenses:[];
            const cents=e=>{const n=albaMoney(e?.amountEur);return Number.isFinite(n)?Math.round(n*100):0};
            const spentCents=expenses.reduce((sum,e)=>sum+cents(e),0);
            const cardCents=expenses.filter(e=>(e.method||'CB')==='CB').reduce((sum,e)=>sum+cents(e),0);
            const cashCents=expenses.filter(e=>e.method==='Espèces').reduce((sum,e)=>sum+cents(e),0);
            return {total:totalCents/100,spent:spentCents/100,remaining:(totalCents-spentCents)/100,card:cardCents/100,cash:cashCents/100,pct:totalCents>0?Math.max(0,Math.min(100,spentCents/totalCents*100)):0};
        }
        function saveCurrencySettings() {
            const trip=getTrip();if(!trip||trip._albaRole==='viewer')return;
            const currency=(document.getElementById('edit-curr-code').value.trim()||'EUR').toUpperCase();
            const official=albaMoney(document.getElementById('edit-curr-rate').value);
            const rawParallel=document.getElementById('edit-curr-rate-parallel').value.trim();
            const parallel=rawParallel?albaMoney(rawParallel):null;
            const totalBudget=albaMoney(document.getElementById('edit-curr-budget').value);
            const chosen=document.getElementById('edit-curr-rate-mode').value;
            if(!/^[A-Z]{3}$/.test(currency)||!Number.isFinite(totalBudget)||totalBudget<0||(currency!=='EUR'&&(!Number.isFinite(official)||official<=0||rawParallel&&(!Number.isFinite(parallel)||parallel<=0)||chosen==='parallel'&&!parallel)))return showToast('Vérifie la devise, le budget et les taux');
            const prev={currency:trip.currency,rate:trip.rate,totalBudget:trip.totalBudget,exchangeRates:trip.exchangeRates,exchangeRateMode:trip.exchangeRateMode};
            trip.currency=currency;trip.exchangeRates={official:currency==='EUR'?1:official,parallel:currency==='EUR'?null:parallel};
            trip.exchangeRateMode=currency==='EUR'?'official':chosen;
            trip.rate=trip.exchangeRateMode==='parallel'?trip.exchangeRates.parallel:trip.exchangeRates.official;
            trip.totalBudget=Math.round(totalBudget*100)/100;
            if(!saveState()){Object.assign(trip,prev);return;}
            if(expCurrency!=='EUR'){expCurrency=currency;document.getElementById('exp-currency-toggle').textContent=currency;}
            closeModal('currency-modal');refreshTripUI();showToast('Devise et budget mis à jour');
        }

        // --- INSPIRATIONS (LIENS CLIQUABLES TIKTOK/INSTA + APPUI LONG POUR MODIFIER) ---
        function toggleInspoBookedFlag() {
            inspoBookedFlag = !inspoBookedFlag;
            const btn = document.getElementById('inspo-booked-toggle');
            if (inspoBookedFlag) {
                btn.textContent = 'Réservé ✓';
                btn.className = 'px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700 transition';
            } else {
                btn.textContent = 'À réserver';
                btn.className = 'px-3 py-2 rounded-xl border border-borderSubtle bg-stoneBg text-[11px] font-medium text-muted transition';
            }
        }

        function handlePhotoUpload(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function(e) {
                pendingPhotoDataUrl = e.target.result;
                document.getElementById('photo-upload-label').textContent = 'Image / QR prêt ✓';
                showToast('Image chargée');
            };
            reader.readAsDataURL(file);
        }

        function pasteDemoLink() {
            document.getElementById('inspo-url-input').value = 'https://www.tiktok.com/@travel/video/sunset-drone-spot';
            document.getElementById('inspo-title-input').value = 'Falaise Sunset & Plan Drone';
            document.getElementById('inspo-address-input').value = 'Muscat, Oman';
            document.getElementById('inspo-category-select').value = 'Drone';
        }

        function detectPlatform(url) {
            const u = (url || '').toLowerCase();
            if (u.includes('tiktok')) return 'TikTok';
            if (u.includes('instagram') || u.includes('instagr.am')) return 'Instagram';
            if (u.includes('booking')) return 'Booking';
            if (u.includes('getyourguide')) return 'GetYourGuide';
            if (u.includes('airbnb')) return 'Airbnb';
            if (u.includes('maps') || u.includes('goo.gl')) return 'Maps';
            return u ? 'Lien Web' : 'Note';
        }

        function addInspiration() {
            const trip = getTrip();if(!trip||trip._albaRole==='viewer')return;
            const url = document.getElementById('inspo-url-input').value.trim();
            const title = document.getElementById('inspo-title-input').value.trim();
            const address = document.getElementById('inspo-address-input').value.trim();
            const city = document.getElementById('inspo-city-input')?.value.trim() || '';
            const phone = document.getElementById('inspo-phone-input').value.trim();
            const whatsapp = document.getElementById('inspo-whatsapp-input').value.trim();
            const website = document.getElementById('inspo-website-input').value.trim();
            const price = document.getElementById('inspo-price-input').value.trim();
            const hours = document.getElementById('inspo-hours-input').value.trim();
            const duration = document.getElementById('inspo-duration-input').value.trim();
            const category = document.getElementById('inspo-category-select').value;

            if (!url && !title && !pendingPhotoDataUrl) {
                showToast('Ajoute un lien, un nom ou une photo');
                return;
            }

            trip.inspirations.unshift({
                id: Date.now(), url, platform: detectPlatform(url),
                title: title || `${category} repéré`,
                address, city, neighborhood:document.getElementById('inspo-neighborhood-input')?.value.trim()||'', category, phone, whatsapp, website, price, hours, duration, notes: '',
                booked: inspoBookedFlag,
                status: 'unorganized', assignedDay: null,
                image: pendingPhotoDataUrl
            });

            if(!saveState()){trip.inspirations.shift();return;}
            document.getElementById('inspo-url-input').value = '';
            document.getElementById('inspo-neighborhood-input').value = '';
            document.getElementById('inspo-title-input').value = '';
            document.getElementById('inspo-address-input').value = '';
            if (document.getElementById('inspo-city-input')) document.getElementById('inspo-city-input').value = '';
            ['inspo-phone-input','inspo-whatsapp-input','inspo-website-input','inspo-price-input','inspo-hours-input','inspo-duration-input'].forEach(id => document.getElementById(id).value = '');
            document.getElementById('photo-upload-label').textContent = 'Joindre Photo, Billet ou QR Code';
            pendingPhotoDataUrl = null;
            if (inspoBookedFlag) toggleInspoBookedFlag();

            renderInspirations();
            if(document.getElementById('alba-inspo-capture-modal'))closeModal('alba-inspo-capture-modal');
            showToast('Enregistré');
        }

        async function toggleInspirationVote(id, choice) {
            const trip = getTrip();
            if (!trip || !trip._albaGroupMode) return;
            if (!albaUserId || storageMode !== 'hybrid') return showToast('Connecte-toi pour voter avec le groupe');
            const validChoices = ['interested','approve','dislike'];
            if (!validChoices.includes(choice)) return;
            const item = trip.inspirations?.find(i => String(i.id) === String(id));
            if (!item) return;
            const current = (item.votes || []).find(v => v.userId === albaUserId);
            const query = supabaseClient.from('trip_inspiration_votes');
            const result = current?.choice === choice
                ? await query.delete().eq('trip_id', trip.id).eq('inspiration_id', String(id)).eq('user_id', albaUserId)
                : await query.upsert({ trip_id: trip.id, inspiration_id: String(id), user_id: albaUserId, choice, updated_at: new Date().toISOString() }, { onConflict: 'trip_id,inspiration_id,user_id' });
            if (result.error) { console.error('Vote ALBA:', result.error); return showToast('Impossible d’enregistrer ton avis'); }
            await loadTripVotes();
            renderInspirations();
        }

        async function refreshTripGroupMode() {
            const trip = getTrip();
            if (!trip) return;
            let hasCloudMembers = false;
            if (storageMode === 'hybrid' && albaUserId) {
                const { data, error } = await supabaseClient.from('trip_members').select('user_id').eq('trip_id', trip.id).limit(1);
                if (!error) hasCloudMembers = (data || []).length > 0;
            }
            trip._albaGroupMode = (trip.companions || []).length > 0 || hasCloudMembers;
            if(getTrip()?.id===trip.id){renderInspirations();applyTripPermissions();}
        }

        async function loadTripVotes() {
            const trip = getTrip();
            if (!trip || !trip._albaGroupMode || storageMode !== 'hybrid' || !albaUserId) return;
            const { data, error } = await supabaseClient.from('trip_inspiration_votes')
                .select('inspiration_id,user_id,choice')
                .eq('trip_id', trip.id);
            if (error) { console.warn('Chargement des votes:', error); return; }
            (trip.inspirations || []).forEach(item => {
                item.votes = (data || []).filter(v => v.inspiration_id === String(item.id))
                    .map(v => ({ userId: v.user_id, choice: v.choice }));
            });
        }

        function openEditInspoModal(id) {
            const trip = getTrip();if(!trip||trip._albaRole==='viewer')return;
            const item = trip.inspirations.find(i => i.id === id);
            if (!item) return;
            editingInspoId = id;
            document.getElementById('edit-inspo-title').value = item.title || '';
            document.getElementById('edit-inspo-url').value = item.url || '';
            document.getElementById('edit-inspo-address').value = item.address || '';
            if (document.getElementById('edit-inspo-city')) document.getElementById('edit-inspo-city').value = item.city || '';
            document.getElementById('edit-inspo-neighborhood').value=item.neighborhood||'';
            document.getElementById('edit-inspo-phone').value = item.phone || '';
            document.getElementById('edit-inspo-whatsapp').value = item.whatsapp || '';
            document.getElementById('edit-inspo-website').value = item.website || '';
            document.getElementById('edit-inspo-price').value = item.price || '';
            document.getElementById('edit-inspo-hours').value = item.hours || '';
            document.getElementById('edit-inspo-duration').value = item.duration || '';
            document.getElementById('edit-inspo-notes').value = item.notes || '';
            document.getElementById('edit-inspo-category').value = item.category || 'Café';
            document.getElementById('edit-inspo-booked').value = item.booked ? 'true' : 'false';
            document.getElementById('edit-inspo-modal').classList.remove('hidden');
        }

        function saveEditedInspiration() {
            const trip = getTrip();if(!trip||trip._albaRole==='viewer')return;
            const item = trip.inspirations.find(i => i.id === editingInspoId);
            if (!item) return;
            item.title = document.getElementById('edit-inspo-title').value.trim() || item.title;
            item.url = document.getElementById('edit-inspo-url').value.trim();
            item.platform = detectPlatform(item.url);
            item.address = document.getElementById('edit-inspo-address').value.trim();
            item.city = document.getElementById('edit-inspo-city')?.value.trim() || '';
            item.neighborhood=document.getElementById('edit-inspo-neighborhood').value.trim();
            item.phone = document.getElementById('edit-inspo-phone').value.trim();
            item.whatsapp = document.getElementById('edit-inspo-whatsapp').value.trim();
            item.website = document.getElementById('edit-inspo-website').value.trim();
            item.price = document.getElementById('edit-inspo-price').value.trim();
            item.hours = document.getElementById('edit-inspo-hours').value.trim();
            item.duration = document.getElementById('edit-inspo-duration').value.trim();
            item.notes = document.getElementById('edit-inspo-notes').value.trim();
            item.category = document.getElementById('edit-inspo-category').value;
            item.booked = document.getElementById('edit-inspo-booked').value === 'true';
            saveState();
            closeModal('edit-inspo-modal');
            renderInspirations();
            showToast('Bloc mis à jour');
        }

        function setInspoFilterStateOnly(f) {
            inspoFilter = f;
            document.querySelectorAll('.inspo-filter-btn').forEach(btn=>{const active=btn.dataset.filter===f;btn.classList.toggle('bg-ink',active);btn.classList.toggle('text-white',active);btn.classList.toggle('bg-white',!active);btn.classList.toggle('text-muted',!active);btn.classList.toggle('border',!active);});
        }
        function setInspoFilter(f) {
            inspoFilter = f;
            activeCategoryPill = 'ALL';
            document.querySelectorAll('.inspo-filter-btn').forEach(btn => {
                if (btn.dataset.filter === f) {
                    btn.classList.add('bg-ink', 'text-white');
                    btn.classList.remove('bg-white', 'text-muted', 'border', 'border-borderSubtle');
                } else {
                    btn.classList.remove('bg-ink', 'text-white');
                    btn.classList.add('bg-white', 'text-muted', 'border', 'border-borderSubtle');
                }
            });
            renderInspirations();
        }

        function setCategoryPill(cat) {
            activeCategoryPill = activeCategoryPill === cat ? 'ALL' : cat;
            renderInspirations();
        }

        function openQrViewer(title, imgSrc, sub) {
            document.getElementById('qr-modal-title').textContent = title;
            document.getElementById('qr-modal-img').src = imgSrc;
            document.getElementById('qr-modal-sub').textContent = sub || 'Justificatif hors-ligne';
            document.getElementById('qr-modal').classList.remove('hidden');
        }

        function inspoPhoneHref(value) { return (value || '').replace(/[^+\d]/g, ''); }
        function inspoWhatsAppHref(value) { return (value || '').replace(/\D/g, ''); }
        function safeExternalUrl(value) {
            try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) ? u.href : ''; } catch (_) { return ''; }
        }

        let inspoSelectionMode = false;
        const inspoSelected = new Set();
        function toggleInspoAdd() {
            const form=document.getElementById('inspo-add-form');
            form.classList.toggle('hidden');
            document.getElementById('inspo-add-toggle').setAttribute('aria-expanded',String(!form.classList.contains('hidden')));
        }
        function clearInspoFilters() {
            document.getElementById('inspo-search').value='';
            window.albaInspoCityFilter='';activeCategoryPill='ALL';setInspoFilter('all');
        }
        function toggleInspoSelection() {
            inspoSelectionMode=!inspoSelectionMode;
            if(!inspoSelectionMode)inspoSelected.clear();
            renderInspirations();
        }
        function updateInspoSelection() {
            const panel=document.getElementById('inspo-batch-panel');
            panel.classList.toggle('hidden', !inspoSelectionMode);
            document.getElementById('inspo-select-toggle').textContent=inspoSelectionMode?'Annuler':'Sélectionner';
            document.getElementById('inspo-selection-count').textContent=inspoSelected.size+' sélectionnée(s)';
            document.querySelectorAll('[data-inspo-select]').forEach(c=>c.checked=inspoSelected.has(c.dataset.inspoSelect));
        }
        function selectVisibleInspirations() {
            document.querySelectorAll('[data-inspo-select]').forEach(c=>inspoSelected.add(c.dataset.inspoSelect));
            updateInspoSelection();
        }
        function applyInspoBatch() {
            const trip=getTrip();if(!trip||trip._albaRole==='viewer')return;
            const city=document.getElementById('inspo-batch-city').value.trim();
            const category=document.getElementById('inspo-batch-category').value;
            if(!inspoSelected.size)return showToast('Sélectionne des inspirations');
            if(!city&&!category)return showToast('Choisis une ville ou une catégorie');
            trip.inspirations.forEach(i=>{if(inspoSelected.has(String(i.id))){if(city)i.city=city;if(category)i.category=category;}});
            if(city){trip.inspirationCities ||= []; if(!trip.inspirationCities.includes(city))trip.inspirationCities.push(city);}
            saveState();inspoSelected.clear();inspoSelectionMode=false;renderInspirations();showToast('Inspirations mises à jour');
        }
        function renderInspirations() {
            const trip = getTrip(); if (!trip) return;
            const batchCategory=document.getElementById('inspo-batch-category');
            if(batchCategory.options.length===1)PLACE_CATEGORIES.forEach(c=>batchCategory.add(new Option(c,c)));
            updateInspoSelection();
            const unorg = trip.inspirations.filter(i => i.status === 'unorganized').length;
            document.getElementById('count-unorganized').textContent = unorg;
            document.getElementById('header-badge-count').textContent = unorg;
            document.getElementById('nav-inspo-dot').classList.toggle('hidden', unorg === 0);

            document.getElementById('inspo-cat-pills').innerHTML = PLACE_CATEGORIES.map(c => {
                const isAct = activeCategoryPill === c;
                return `<button onclick="setCategoryPill('${c}')" class="shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-semibold transition ${isAct ? 'bg-sand text-white' : 'bg-white text-muted border border-borderSubtle'}">${c}</button>`;
            }).join('');

            const normalizeSearch=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
            const search=normalizeSearch(document.getElementById('inspo-search').value.trim());
            const filtered = trip.inspirations.filter(i => {
                if(search&&!['title','address','city','category','notes','platform'].some(k=>normalizeSearch(i[k]).includes(search)))return false;
                if (activeCategoryPill !== 'ALL' && i.category !== activeCategoryPill) return false;
                if (window.albaInspoCityFilter && String(i.city || '').toLocaleLowerCase() !== String(window.albaInspoCityFilter).toLocaleLowerCase()) return false;
                if (inspoFilter === 'unorganized') return i.status === 'unorganized';
                if (inspoFilter === 'booked') return i.booked || i.image;
                if (inspoFilter === 'planned') return i.status === 'planned';
                return true;
            });

                        const cityNames = [...new Set([...(trip.inspirationCities || []), ...(trip.inspirations || []).map(i => i.city || '').filter(Boolean)].map(v => String(v).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
            const cityList = document.getElementById('inspo-cities-list');
            if (cityList) cityList.innerHTML = cityNames.length ? cityNames.map(city => {
                const count = (trip.inspirations || []).filter(i => String(i.city || '').toLocaleLowerCase() === city.toLocaleLowerCase()).length;
                return '<button type="button" onclick="filterInspirationsByCity('+JSON.stringify(city).replace(/"/g,'&quot;')+')" class="rounded-full px-3 py-2 text-[10px] font-semibold bg-white/70 border border-white/80 text-ink shadow-sm backdrop-blur-xl">'+city+' <span class="text-muted">· '+count+'</span></button>';
            }).join('') : '<p class="text-[10px] text-muted">Ajoute une ville pour commencer à organiser tes idées.</p>';
            const citySection = document.getElementById('inspo-cities-section');
            if (citySection) citySection.classList.remove('hidden');
            const cityFilterLabel = document.getElementById('inspo-city-filter-label');
            if (cityFilterLabel) cityFilterLabel.textContent = window.albaInspoCityFilter ? 'Filtre : '+window.albaInspoCityFilter : 'Toutes les villes';
            const container = document.getElementById('inspirations-list');
            if (!filtered.length) {
                if(search || inspoFilter!=='all' || activeCategoryPill!=='ALL' || window.albaInspoCityFilter) {container.innerHTML='<div class="alba-empty-chart">Aucune idée ne correspond aux filtres.</div>';return;}
                container.innerHTML = `<div class="text-center py-9 px-5 bg-white rounded-2xl border border-borderSubtle"><div class="mx-auto mb-3 grid place-items-center w-12 h-12 rounded-2xl bg-brandBg text-sand"><i data-lucide="sparkles" class="w-6 h-6"></i></div><p class="text-sm font-semibold text-ink">Ton carnet est encore libre</p><p class="text-xs text-muted mt-1">Ajoute une adresse, une activité ou une envie pour commencer.</p></div>`;
                window.lucide?.createIcons?.();
                return;
            }

            container.innerHTML = filtered.map(item => `
                <div data-inspo-id="${escapeHtml(item.id)}" class="inspo-card-item long-press-hint bg-white rounded-2xl p-3.5 border border-borderSubtle space-y-2.5 transition">
                    <div class="flex items-start justify-between gap-2">
                        ${inspoSelectionMode?'<label class="alba-checkbox"><input type="checkbox" data-inspo-select="'+escapeHtml(item.id)+'" aria-label="Sélectionner '+escapeHtml(item.title)+'" '+(inspoSelected.has(String(item.id))?'checked':'')+'></label>':''}
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sandLight text-sand">${escapeHtml(item.category)}</span>
                            ${item.url ? `
                                <a href="${escapeHtml(safeExternalUrl(item.url)||'#')}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-ink text-white flex items-center gap-1 active:scale-95 transition">
                                    <i data-lucide="external-link" class="w-2.5 h-2.5"></i> Ouvrir ${item.platform}
                                </a>
                            ` : `<span class="px-2 py-0.5 rounded-md text-[10px] font-medium bg-stoneBg text-muted border border-borderSubtle">${escapeHtml(item.platform)}</span>`}
                            ${item.booked ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700">Réservé ✓</span>` : ''}
                        </div>
                        <div class="flex items-center gap-1">
                            ${item.status === 'planned' ? `<span class="text-[10px] font-semibold text-ink bg-stoneBg px-2 py-0.5 rounded-full">Jour ${item.assignedDay}</span>` : ''}
                            <button onclick="openEditInspoModal(${item.id})" class="p-1 text-muted hover:text-ink" title="Modifier"><i data-lucide="pencil" class="w-3 h-3"></i></button>
                        </div>
                    </div>
                    <div>
                        <h3 class="text-xs font-semibold text-ink">${escapeHtml(item.title)}</h3>
                        ${item.address ? `<a href="https://maps.google.com/?q=${encodeURIComponent(item.address)}" target="_blank" rel="noopener" class="text-[11px] text-sand flex items-center gap-1 mt-0.5"><i data-lucide="map-pin" class="w-3 h-3"></i> ${escapeHtml(item.address)}</a>` : ''}
                        ${(item.price || item.hours || item.duration) ? `<div class="flex flex-wrap gap-2 mt-2">${item.price ? `<span class="text-[10px] text-muted flex items-center gap-1"><i data-lucide="wallet" class="w-3 h-3"></i>${escapeHtml(item.price)}</span>` : ''}${item.hours ? `<span class="text-[10px] text-muted flex items-center gap-1"><i data-lucide="clock-3" class="w-3 h-3"></i>${escapeHtml(item.hours)}</span>` : ''}${item.duration ? `<span class="text-[10px] text-muted flex items-center gap-1"><i data-lucide="timer" class="w-3 h-3"></i>${escapeHtml(item.duration)}</span>` : ''}</div>` : ''}
                        ${item.notes ? `<p class="text-[11px] text-muted mt-2 whitespace-pre-line">${escapeHtml(item.notes)}</p>` : ''}
                    </div>
                    ${trip._albaGroupMode ? `
                    <div class="rounded-xl bg-stoneBg border border-borderSubtle p-3 space-y-2">
                        <div class="flex items-center justify-between"><p class="text-[10px] font-semibold text-ink">Avis du groupe</p><span class="text-[9px] text-muted">${(item.votes || []).length} avis</span></div>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${[['interested','♡ Ça me tente'],['approve','✓ Je valide'],['dislike','✕ Pas pour moi']].map(([choice,label]) => {
                                const count = (item.votes || []).filter(v => v.choice === choice).length;
                                const mine = (item.votes || []).some(v => v.userId === albaUserId && v.choice === choice);
                                return `<button onclick="toggleInspirationVote('${item.id}','${choice}')" class="rounded-lg px-1.5 py-2 text-[9px] font-semibold ${mine ? 'bg-sand text-white' : 'bg-white text-ink border border-borderSubtle'}">${label}<span class="block text-[9px] opacity-75">${count}</span></button>`;
                            }).join('')}
                        </div>
                    </div>` : ''}
                    ${(item.phone || item.whatsapp || safeExternalUrl(item.website)) ? `<div class="flex flex-wrap gap-2 pt-1">${item.phone ? `<a href="tel:${inspoPhoneHref(item.phone)}" class="text-[10px] font-semibold px-2.5 py-1.5 rounded-lg bg-stoneBg text-ink">☎ Appeler</a>` : ''}${item.whatsapp ? `<a href="https://wa.me/${inspoWhatsAppHref(item.whatsapp)}" target="_blank" rel="noopener" class="text-[10px] font-semibold px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700">WhatsApp</a>` : ''}${safeExternalUrl(item.website) ? `<a href="${safeExternalUrl(item.website)}" target="_blank" rel="noopener" class="text-[10px] font-semibold px-2.5 py-1.5 rounded-lg bg-stoneBg text-ink">Site / Réservation ↗</a>` : ''}</div>` : ''}
                    <div class="pt-1.5 flex items-center justify-between border-t border-stoneBg">
                        <div class="flex items-center gap-3">
                            <button onclick="deleteInspiration(${item.id})" class="text-[11px] text-muted hover:text-red-500">Supprimer</button>
                            ${item.image ? `<button onclick="openQrViewer('${item.title.replace(/'/g, "\\'")}', '${item.image}', '${item.address || ''}')" class="text-[11px] font-semibold text-sand flex items-center gap-1"><i data-lucide="qr-code" class="w-3.5 h-3.5"></i> Voir QR / Photo</button>` : ''}
                        </div>
                        <button onclick="openAssignModal(${item.id})" class="text-[11px] font-semibold text-ink hover:text-sand flex items-center gap-1">
                            <i data-lucide="calendar-plus" class="w-3.5 h-3.5 text-sand"></i> Planifier
                        </button>
                    </div>
                </div>
            `).join('');

            // Bind long-press on each inspiration card
            container.querySelectorAll('[data-inspo-select]').forEach(c=>c.addEventListener('change',()=>{if(c.checked)inspoSelected.add(c.dataset.inspoSelect);else inspoSelected.delete(c.dataset.inspoSelect);updateInspoSelection();}));
            container.querySelectorAll('.inspo-card-item').forEach(card => {
                const id = trip.inspirations.find(i=>String(i.id)===card.dataset.inspoId)?.id;
                bindLongPress(card, () => openEditInspoModal(id));
            });

            lucide.createIcons();
        }

        function addInspirationCity() {
            const trip = getTrip();
            const input = document.getElementById('inspo-new-city');
            const city = (input?.value || '').trim();
            if (!city) return showToast('Saisis le nom d’une ville');
            trip.inspirationCities = Array.isArray(trip.inspirationCities) ? trip.inspirationCities : [];
            if (!trip.inspirationCities.some(v => String(v).toLocaleLowerCase() === city.toLocaleLowerCase())) trip.inspirationCities.push(city);
            if (input) input.value = '';
            saveState(); renderInspirations(); showToast('Ville ajoutée');
        }
        function filterInspirationsByCity(city) {
            window.albaInspoCityFilter = window.albaInspoCityFilter === city ? '' : city;
            renderInspirations();
            const container = document.getElementById('inspirations-list');
            if (container) container.scrollIntoView({behavior:'smooth',block:'start'});
            showToast(window.albaInspoCityFilter ? 'Filtre : '+city : 'Toutes les villes');
        }

        function deleteInspiration(id) {
            const trip = getTrip();if(!trip||trip._albaRole==='viewer')return;
            trip.inspirations = trip.inspirations.filter(i => i.id !== id);
            saveState();
            renderInspirations();
        }

        function openAssignModal(id) {
            const trip = getTrip();
            activeAssignInspoId = id;
            const item = trip.inspirations.find(i => i.id === id);
            document.getElementById('assign-modal-title').textContent = item.title;
            const sel = document.getElementById('assign-day-select');
            sel.innerHTML = Object.keys(trip.daysMeta).map(d => `<option value="${d}">${trip.daysMeta[d].title}</option>`).join('');
            document.getElementById('assign-modal').classList.remove('hidden');
        }

        function confirmAssignInspiration() {
            const trip = getTrip();
            const day = parseInt(document.getElementById('assign-day-select').value);
            const time = document.getElementById('assign-time-input').value || '15:00';
            const item = trip.inspirations.find(i => i.id === activeAssignInspoId);

            if (item) {
                item.status = 'planned';
                item.assignedDay = day;
                if (!trip.itinerary[day]) trip.itinerary[day] = [];
                trip.itinerary[day].push({
                    id: Date.now(), sourceInspirationId: item.id, time, title: item.title,
                    address: item.address || '', transit: '',
                    booked: item.booked, tag: item.category
                });
                trip.itinerary[day].sort((a, b) => a.time.localeCompare(b.time));
            }

            closeModal('assign-modal');
            selectedDay = day;
            saveState();
            refreshTripUI();
            showToast(`Programmé au Jour ${day}`);
        }

        // --- ALBA MAP : géocodage réel + itinéraires routiers ---
        let mapRefreshToken = 0;
        const ALBA_GEOCODE_URL = 'https://nominatim.openstreetmap.org/search';
        const ALBA_ROUTE_URL = 'https://router.project-osrm.org/route/v1/driving/';

        function escapeHtml(value) {
            return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
        }

        function toggleItineraryMap() {
            if(!window.L) return showToast('Carte indisponible hors connexion');
            const wrapper = document.getElementById('itinerary-map-wrapper');
            wrapper.classList.toggle('hidden');
            if (!wrapper.classList.contains('hidden')) {
                populateMapFilters();
                setTimeout(() => refreshItineraryMap(), 120);
            }
        }

        function populateMapFilters() {
            const trip = getTrip();
            const daySel = document.getElementById('map-day-filter');
            const previous = daySel.value || 'ALL';
            daySel.innerHTML = `<option value="ALL">Tous les jours</option>` + Object.keys(trip.daysMeta).map(d => `<option value="${d}">Jour ${d}</option>`).join('');
            daySel.value = [...daySel.options].some(o => o.value === previous) ? previous : 'ALL';
            const catSel = document.getElementById('map-cat-filter');
            const prevCat = catSel.value || 'ALL';
            catSel.innerHTML = `<option value="ALL">Toutes catégories</option>` + PLACE_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('');
            catSel.value = [...catSel.options].some(o => o.value === prevCat) ? prevCat : 'ALL';
        }

        function setMapStatus(message) {
            const el = document.getElementById('map-status');
            if (el) el.textContent = message;
        }

        async function geocodeItineraryStep(step, destination) {
            if (Number.isFinite(Number(step.lat)) && Number.isFinite(Number(step.lon))) return [Number(step.lat), Number(step.lon)];
            const query = [step.address || step.title, destination].filter(Boolean).join(', ');
            if (!query.trim()) return null;
            try {
                const url = `${ALBA_GEOCODE_URL}?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`;
                const response = await fetch(url, { headers: { 'Accept': 'application/json' } });
                if (!response.ok) throw new Error('Géocodage indisponible');
                const results = await response.json();
                if (!results.length) return null;
                step.lat = Number(results[0].lat);
                step.lon = Number(results[0].lon);
                return [step.lat, step.lon];
            } catch (error) {
                console.warn('ALBA geocoding:', error);
                return null;
            }
        }

        function formatRouteDuration(seconds) {
            const mins = Math.round(seconds / 60);
            if (mins < 60) return `${mins} min`;
            const hours = Math.floor(mins / 60);
            const rest = mins % 60;
            return rest ? `${hours} h ${rest} min` : `${hours} h`;
        }

        async function fetchDrivingRoute(points) {
            if (points.length < 2) return null;
            const coordinates = points.map(p => `${p[1]},${p[0]}`).join(';');
            const response = await fetch(`${ALBA_ROUTE_URL}${coordinates}?overview=full&geometries=geojson&steps=false`);
            if (!response.ok) throw new Error('Calcul routier indisponible');
            const payload = await response.json();
            if (payload.code !== 'Ok' || !payload.routes?.length) throw new Error('Aucun itinéraire routier trouvé');
            return payload.routes[0];
        }

        async function refreshItineraryMap() {
            const trip = getTrip();
            if (!trip || typeof L === 'undefined') { setMapStatus('La carte ne peut pas être chargée pour le moment.'); return; }
            const token = ++mapRefreshToken;
            if (!leafletMap) {
                leafletMap = L.map('alba-leaflet-map', { zoomControl: true, scrollWheelZoom: false }).setView([20, 0], 2);
                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(leafletMap);
                leafletLayerGroup = L.layerGroup().addTo(leafletMap);
            }
            leafletMap.invalidateSize();
            leafletLayerGroup.clearLayers();
            const dayFilter = document.getElementById('map-day-filter').value;
            const catFilter = document.getElementById('map-cat-filter').value;
            const days = dayFilter === 'ALL' ? Object.keys(trip.itinerary || {}) : [dayFilter];
            const groups = [];
            days.forEach(day => {
                const steps = (trip.itinerary[day] || []).filter(step => catFilter === 'ALL' || step.tag === catFilter);
                if (steps.length) groups.push({ day, steps });
            });
            const totalStops = groups.reduce((n, group) => n + group.steps.length, 0);
            document.getElementById('map-stop-count').textContent = `${totalStops} ${totalStops > 1 ? 'étapes' : 'étape'}`;
            document.getElementById('map-distance-stat').textContent = 'Calcul…';
            document.getElementById('map-time-stat').textContent = 'Calcul…';
            const details = document.getElementById('map-route-details');
            details.innerHTML = '';
            if (!totalStops) {
                document.getElementById('map-distance-stat').textContent = '—';
                document.getElementById('map-time-stat').textContent = '—';
                details.innerHTML = '<p class="text-[11px] text-muted">Aucune étape ne correspond à ces filtres.</p>';
                setMapStatus('Ajoutez des étapes à votre programme pour les voir apparaître ici.');
                return;
            }
            setMapStatus('Recherche des lieux et calcul des itinéraires…');
            let totalMeters = 0, totalSeconds = 0, locatedCount = 0;
            const allBounds = [];
            let markerIndex = 0;
            for (const group of groups) {
                const located = [];
                for (const step of group.steps) {
                    if (token !== mapRefreshToken) return;
                    const alreadyGeocoded = Number.isFinite(Number(step.lat)) && Number.isFinite(Number(step.lon));
                    const coords = await geocodeItineraryStep(step, trip.destination || '');
                    if (coords) {
                        located.push({ step, coords, day: group.day, number: ++markerIndex });
                        locatedCount++;
                        allBounds.push(coords);
                        const marker = L.marker(coords, { title: step.title }).bindPopup(`<strong>Jour ${group.day} · ${step.time || ''}</strong><br>${escapeHtml(step.title || 'Étape')}<br><small>${escapeHtml(step.tag || '')}</small>`);
                        leafletLayerGroup.addLayer(marker);
                    }
                    if (!alreadyGeocoded) await new Promise(resolve => setTimeout(resolve, 1100));
                }
                if (located.length > 1) {
                    const routeKey = `${group.day}:${located.map(p => String(p.step.id || p.step.title || '')).join('|')}`;
                    try {
                        const route = await fetchDrivingRoute(located.map(p => p.coords));
                        if (token !== mapRefreshToken) return;
                        totalMeters += route.distance;
                        totalSeconds += route.duration;
                        const routeCoords = route.geometry.coordinates.map(c => [c[1], c[0]]);
                        L.polyline(routeCoords, { color: '#B77A5F', weight: 5, opacity: .9, lineCap: 'round', lineJoin: 'round' }).addTo(leafletLayerGroup);
                        if (!trip.mapRouteCache) trip.mapRouteCache = {};
                        const rawGeometry = route.geometry.coordinates;
                        const stride = Math.max(1, Math.ceil(rawGeometry.length / 300));
                        const compactGeometry = rawGeometry.filter((point, index) => index === 0 || index === rawGeometry.length - 1 || index % stride === 0);
                        trip.mapRouteCache[routeKey] = { geometry: compactGeometry, distance: route.distance, duration: route.duration, savedAt: Date.now() };
                        details.insertAdjacentHTML('beforeend', `<div class="rounded-xl border border-borderSubtle p-3"><div class="flex items-center justify-between"><p class="text-[11px] font-bold text-ink">Jour ${group.day}</p><p class="text-[10px] font-semibold text-sand">${(route.distance / 1000).toFixed(1).replace('.', ',')} km · ${formatRouteDuration(route.duration)}</p></div><div class="mt-2 space-y-1">${located.map((p,i)=>`<div class="flex items-center gap-2 text-[10px] text-muted"><span class="w-5 h-5 rounded-full bg-sandLight text-sand font-bold flex items-center justify-center">${i+1}</span><span class="truncate flex-1">${escapeHtml(p.step.title || 'Étape')}</span><span>${escapeHtml(p.step.time || '')}</span></div>`).join('')}</div></div>`);
                    } catch (error) {
                        console.warn('ALBA routing:', error);
                        const cachedRoute = trip.mapRouteCache?.[routeKey];
                        if (cachedRoute?.geometry?.length) {
                            totalMeters += Number(cachedRoute.distance || 0);
                            totalSeconds += Number(cachedRoute.duration || 0);
                            const cachedCoords = cachedRoute.geometry.map(c => [c[1], c[0]]);
                            L.polyline(cachedCoords, { color: '#B77A5F', weight: 5, opacity: .65, dashArray: '7 7', lineCap: 'round', lineJoin: 'round' }).addTo(leafletLayerGroup);
                            details.insertAdjacentHTML('beforeend', `<div class="rounded-xl border border-borderSubtle p-3"><div class="flex items-center justify-between"><p class="text-[11px] font-bold text-ink">Jour ${group.day} · itinéraire mémorisé</p><p class="text-[10px] font-semibold text-sand">${(Number(cachedRoute.distance || 0) / 1000).toFixed(1).replace('.', ',')} km · ${formatRouteDuration(Number(cachedRoute.duration || 0))}</p></div><p class="text-[10px] text-muted mt-1">Dernier trajet calculé enregistré sur cet appareil ou synchronisé avec le voyage.</p></div>`);
                        } else {
                            details.insertAdjacentHTML('beforeend', `<div class="rounded-xl border border-amber-200 bg-amber-50 p-3"><p class="text-[11px] font-bold text-amber-900">Jour ${group.day} · Route non calculée</p><p class="text-[10px] text-amber-800 mt-1">Le service de calcul routier ne répond pas et aucun trajet mémorisé n'est disponible. Les étapes restent visibles sur la carte.</p></div>`);
                        }
                    }
                } else if (located.length === 1) {
                    details.insertAdjacentHTML('beforeend', `<div class="rounded-xl border border-borderSubtle p-3"><p class="text-[11px] font-bold text-ink">Jour ${group.day}</p><p class="text-[10px] text-muted mt-1">${escapeHtml(located[0].step.title || 'Étape')} · Une seule étape localisée</p></div>`);
                } else {
                    details.insertAdjacentHTML('beforeend', `<div class="rounded-xl border border-amber-200 bg-amber-50 p-3"><p class="text-[10px] text-amber-800">Jour ${group.day} : aucun lieu localisé. Ajoutez une adresse plus précise.</p></div>`);
                }
            }
            if (token !== mapRefreshToken) return;
            document.getElementById('map-distance-stat').textContent = totalMeters ? `${(totalMeters / 1000).toFixed(1).replace('.', ',')} km` : '—';
            document.getElementById('map-time-stat').textContent = totalSeconds ? formatRouteDuration(totalSeconds) : '—';
            if (allBounds.length) leafletMap.fitBounds(allBounds, { padding: [35, 35], maxZoom: 15 });
            else leafletMap.setView([20, 0], 2);
            if (typeof saveState === 'function') saveState();
            setMapStatus(locatedCount === totalStops ? `${locatedCount} lieux localisés · routes calculées` : `${locatedCount}/${totalStops} lieux localisés · précisez les adresses manquantes`);
            if (!details.children.length) details.innerHTML = '<p class="text-[11px] text-muted">Aucun trajet routier calculable pour cette sélection.</p>';
        }

        function computeAutoTransit(prevStep, currStep) {
            if (currStep.transit && currStep.transit.trim() !== '') return currStep.transit;
            return 'Trajet réel disponible sur ALBA MAP';
        }

        function moveItineraryStep(stepId, dir) {
            const trip = getTrip(); if (!trip || trip._albaRole === 'viewer') return;
            const steps = trip.itinerary[selectedDay] || [];
            const idx = steps.findIndex(s => String(s.id) === String(stepId));
            const targetIdx = idx + dir;
            if (idx === -1 || targetIdx < 0 || targetIdx >= steps.length) return;
            const tmp = steps[idx];
            steps[idx] = steps[targetIdx];
            steps[targetIdx] = tmp;
            saveState();
            renderItinerary();
            showToast('Étape déplacée');
        }

        function removeItineraryStep(stepId) {
            const trip = getTrip();
            const steps = trip.itinerary[selectedDay] || [];
            const index = steps.findIndex(step => String(step.id) === String(stepId));
            if (index < 0) return;
            const [removed] = steps.splice(index, 1);
            if (removed.sourceInspirationId != null) {
                const idea = (trip.inspirations || []).find(item => (removed.sourceInspirationId != null && String(item.id) === String(removed.sourceInspirationId)) || (removed.sourceInspirationId == null && item.status === 'planned' && String(item.title || '').trim().toLowerCase() === String(removed.title || '').trim().toLowerCase() && Number(item.assignedDay) === Number(selectedDay)));
                if (idea) {
                    idea.status = 'unorganized';
                    idea.assignedDay = null;
                    showToast('Activité remise dans Idées');
                } else {
                    showToast('Étape retirée du programme');
                }
            } else {
                showToast('Étape supprimée du programme');
            }
            saveState();
            refreshTripUI();
        }

        function reorderItineraryFromDOM() {
            const trip = getTrip(); if (!trip || trip._albaRole === 'viewer') return;
            const current = trip.itinerary[selectedDay] || [];
            const byId = new Map(current.map(step => [String(step.id), step]));
            const ids = [...document.querySelectorAll('#itinerary-timeline .step-draggable-item')].map(el => el.dataset.stepId);
            if (ids.length !== current.length) return;
            trip.itinerary[selectedDay] = ids.map(id => byId.get(String(id))).filter(Boolean);
            saveState();
            renderItinerary();
            if (typeof refreshItineraryMap === 'function' && document.getElementById('itinerary-map-wrapper') && !document.getElementById('itinerary-map-wrapper').classList.contains('hidden')) refreshItineraryMap();
            showToast('Ordre du programme mis à jour');
        }

        function bindItineraryDrag(container) {
            if (getTrip()?._albaRole === 'viewer') return;
            container.querySelectorAll('.step-drag-handle').forEach(handle => {
                let drag = null;
                handle.addEventListener('pointerdown', e => {
                    if (e.button !== 0 || drag) return;
                    e.preventDefault();
                    const card = handle.closest('.step-draggable-item');
                    drag = { card, id:e.pointerId, y:e.clientY, start:e.clientY, active:false, children:[...container.children] };
                    handle.setPointerCapture(e.pointerId);
                });
                handle.addEventListener('pointermove', e => {
                    if (!drag || e.pointerId !== drag.id) return;
                    if (!drag.active && Math.abs(e.clientY-drag.start) < 6) return;
                    if (!drag.active) { drag.active=true; drag.card.classList.add('dragging-section'); try {navigator.vibrate?.(12)} catch(_){} }
                    e.preventDefault();
                    drag.y=e.clientY;
                    const siblings=[...container.querySelectorAll('.step-draggable-item')].filter(el=>el!==drag.card);
                    const target=siblings.find(el=>e.clientY<el.getBoundingClientRect().top+el.getBoundingClientRect().height/2);
                    if (target && target.previousElementSibling !== drag.card) container.insertBefore(drag.card,target);
                    else if (!target && container.lastElementChild !== drag.card) container.append(drag.card);
                    // Moving a captured node may release capture in WebKit; capture again if needed.
                    if (!handle.hasPointerCapture(e.pointerId)) { try{handle.setPointerCapture(e.pointerId)}catch(_){} }
                    const scroller=document.getElementById('app-viewport'), bounds=scroller.getBoundingClientRect();
                    if(e.clientY<bounds.top+56)scroller.scrollTop-=16;
                    if(e.clientY>bounds.bottom-100)scroller.scrollTop+=16;
                });
                const finish=(e,cancelled=false)=>{
                    if(!drag||e.pointerId!==drag.id)return;
                    const current=drag;drag=null;current.card.classList.remove('dragging-section');
                    if(cancelled){current.children.forEach(node=>container.append(node));return;}
                    if(current.active)reorderItineraryFromDOM();
                };
                handle.addEventListener('pointerup', e=>finish(e));
                handle.addEventListener('pointercancel', e=>finish(e,true));
            });
        }

        function openEditTransitModal(stepId) {
            const trip = getTrip();
            const steps = trip.itinerary[selectedDay] || [];
            const idx = steps.findIndex(s => String(s.id) === String(stepId));
            if (idx <= 0) return;
            editingTransitStepId = stepId;
            document.getElementById('edit-transit-val').value = computeAutoTransit(steps[idx - 1], steps[idx]);
            document.getElementById('transit-modal').classList.remove('hidden');
        }

        function saveEditedTransit() {
            const trip = getTrip();
            const steps = trip.itinerary[selectedDay] || [];
            const step = steps.find(s => s.id === editingTransitStepId);
            if (step) step.transit = document.getElementById('edit-transit-val').value.trim();
            closeModal('transit-modal');
            saveState();
            renderItinerary();
            showToast('Trajet mis à jour');
        }

        // --- DATES DU VOYAGE & MÉTÉO PAR JOUR (Open-Meteo, sans clé API) ---
        function addDaysToISO(iso, days) {
            if (!iso) return '';
            const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + days);
            return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        }
        function syncTripDayDates(trip) {
            if (!trip || !trip.startDate) return;
            if (!trip.daysMeta) trip.daysMeta = {};
            if (!trip.itinerary) trip.itinerary = {};
            const requiredDays = Math.max(1, Math.min(Number(trip.duration)||1, 60));
            for (let day=1; day<=requiredDays; day++) {
                if (!trip.daysMeta[day]) trip.daysMeta[day] = { title: `Jour ${day} • Programme`, date: addDaysToISO(trip.startDate,day-1) };
                else trip.daysMeta[day].date = addDaysToISO(trip.startDate,day-1);
                if (!trip.itinerary[day]) trip.itinerary[day] = [];
            }
            Object.keys(trip.daysMeta).forEach(k => { if (Number(k)>requiredDays) trip.daysMeta[k].date = addDaysToISO(trip.startDate,Number(k)-1); });
        }
        function prettyDate(iso) {
            if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
            return new Date(iso+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
        }
        function weatherDescription(code) {
            const map = {0:['Ensoleillé','sun'],1:['Peu nuageux','cloud-sun'],2:['Éclaircies','cloud-sun'],3:['Nuageux','cloud'],45:['Brouillard','cloud-fog'],48:['Brouillard givrant','cloud-fog'],51:['Bruine légère','cloud-drizzle'],53:['Bruine','cloud-drizzle'],55:['Bruine forte','cloud-drizzle'],56:['Bruine verglaçante','cloud-snow'],57:['Bruine verglaçante','cloud-snow'],61:['Pluie faible','cloud-rain'],63:['Pluie','cloud-rain'],65:['Forte pluie','cloud-rain'],66:['Pluie verglaçante','cloud-snow'],67:['Pluie verglaçante','cloud-snow'],71:['Neige faible','snowflake'],73:['Neige','snowflake'],75:['Forte neige','snowflake'],77:['Grains de neige','snowflake'],80:['Averses faibles','cloud-rain'],81:['Averses','cloud-rain'],82:['Fortes averses','cloud-rain'],85:['Averses de neige','snowflake'],86:['Fortes averses de neige','snowflake'],95:['Orage','cloud-lightning'],96:['Orage et grêle','cloud-lightning'],99:['Orage violent et grêle','cloud-lightning']};
            return map[code] || ['Conditions variables','cloud'];
        }
        let albaWeatherRequest = 0;
        function saveDayWeatherLocation() {
            const trip = getTrip(); if (!trip) return;
            if (!trip.daysMeta[selectedDay]) trip.daysMeta[selectedDay] = {title:`Jour ${selectedDay}`,date:''};
            trip.daysMeta[selectedDay].weatherLocation = document.getElementById('day-weather-location').value.trim();
            saveState(); loadDayWeather(true); showToast(trip.daysMeta[selectedDay].weatherLocation ? 'Lieu météo de la journée mis à jour' : 'Lieu météo : destination du voyage');
        }
        async function loadDayWeather(force=false) {
            const trip = getTrip(); const target = document.getElementById('day-weather-content');
            if (!trip || !target) return;
            const dayMeta = trip.daysMeta?.[selectedDay] || {};
            const date = dayMeta.date && /^\d{4}-\d{2}-\d{2}$/.test(dayMeta.date) ? dayMeta.date : (trip.startDate ? addDaysToISO(trip.startDate, selectedDay-1) : '');
            if (!date) { target.innerHTML = 'Renseigne les dates du voyage dans les détails du voyage pour activer la météo.'; return; }
            const locationQuery = (dayMeta.weatherLocation || trip.destination || '').trim();
            const locationInput = document.getElementById('day-weather-location'); if (locationInput && locationInput.value !== (dayMeta.weatherLocation || '')) locationInput.value = dayMeta.weatherLocation || '';
            const cacheKey = `${locationQuery}|${date}`;
            const cached = trip.weatherCache?.[cacheKey];
            if (!force && cached && Date.now()-cached.savedAt < 6*60*60*1000) { renderWeatherResult(cached); return; }
            const requestId = ++albaWeatherRequest;
            target.innerHTML = '<span class="inline-flex items-center gap-2"><span class="animate-pulse">●</span> Recherche des prévisions météo…</span>';
            try {
                const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(locationQuery)}&count=1&language=fr&format=json`;
                const geoRes = await fetch(geoUrl); if (!geoRes.ok) throw new Error('Géolocalisation indisponible');
                const geo = await geoRes.json(); const place = geo.results?.[0];
                if (!place) throw new Error('Lieu introuvable. Essaie une ville plus précise (ex. Mascate, Oman).');
                const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=16`;
                const wxRes = await fetch(wxUrl); if (!wxRes.ok) throw new Error('Prévisions indisponibles');
                const wx = await wxRes.json(); const i = wx.daily?.time?.indexOf(date) ?? -1;
                if (requestId !== albaWeatherRequest) return;
                if (i < 0) { target.innerHTML = `<div class="font-semibold text-ink">Prévisions pas encore disponibles</div><p class="mt-1">Les prévisions fiables sont généralement accessibles jusqu’à 16 jours. ALBA affichera la météo dès que la date entrera dans cette fenêtre.</p>`; return; }
                const [label, icon] = weatherDescription(wx.daily.weather_code[i]);
                const result = { date, place: `${place.name}${place.country ? ', '+place.country : ''}`, label, icon, max: wx.daily.temperature_2m_max[i], min: wx.daily.temperature_2m_min[i], rain: wx.daily.precipitation_probability_max?.[i], wind: wx.daily.wind_speed_10m_max?.[i], savedAt: Date.now() };
                if (!trip.weatherCache) trip.weatherCache = {}; trip.weatherCache[cacheKey] = result; saveState(); renderWeatherResult(result);
            } catch (err) { if (requestId === albaWeatherRequest) target.innerHTML = `<span class="text-amber-700">${String(err.message || 'Météo indisponible')}</span><p class="mt-1">Vérifie la destination et ta connexion Internet.</p>`; }
        }
        function renderWeatherResult(w) {
            const target = document.getElementById('day-weather-content'); if (!target) return;
            target.innerHTML = `<div class="flex items-center justify-between gap-3"><div class="flex items-center gap-2"><i data-lucide="${w.icon}" class="w-7 h-7 text-sand"></i><div><p class="text-sm font-bold text-ink">${w.label}</p><p class="text-[10px] text-muted">${w.place} · ${prettyDate(w.date)}</p></div></div><div class="text-right"><p class="text-lg font-bold text-ink">${Math.round(w.max)}° <span class="text-muted font-normal">/ ${Math.round(w.min)}°</span></p><p class="text-[9px] text-muted">Max / min</p></div></div><div class="grid grid-cols-2 gap-2 pt-1"><div class="bg-stoneBg rounded-lg px-2.5 py-2 text-[10px] text-muted">Pluie : <b class="text-ink">${w.rain ?? '—'}%</b></div><div class="bg-stoneBg rounded-lg px-2.5 py-2 text-[10px] text-muted">Vent : <b class="text-ink">${w.wind ?? '—'} km/h</b></div></div>`;
            if (window.lucide) lucide.createIcons();
        }

        function renderDaySelector() {
            const trip = getTrip();
            document.getElementById('day-selector').innerHTML = Object.keys(trip.daysMeta).map(dStr => {
                const d = parseInt(dStr);
                const active = d === selectedDay;
                return `<button onclick="selectDay(${d})" title="${trip.daysMeta[d].date || ''}" class="shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${active ? 'bg-ink text-white' : 'bg-white text-muted border border-borderSubtle'}">Jour ${d}</button>`;
            }).join('');
        }

        function selectDay(d) {
            selectedDay = d;
            renderDaySelector();
            renderItinerary();
            if (!document.getElementById('itinerary-map-wrapper').classList.contains('hidden')) {
                document.getElementById('map-day-filter').value = String(d);
                refreshItineraryMap();
            }
        }

        function editSelectedDayTitle() {
            const trip = getTrip();
            if (!trip) return;
            const meta = trip.daysMeta[selectedDay] || (trip.daysMeta[selectedDay] = { date: '' });
            const currentTitle = meta.title || `Jour ${selectedDay}`;
            const nextTitle = window.prompt('Nom de cette journée', currentTitle);
            if (nextTitle === null) return;
            const cleanTitle = nextTitle.trim();
            if (!cleanTitle) return showToast('Le nom de la journée ne peut pas être vide');
            meta.title = cleanTitle;
            saveState();
            renderDaySelector();
            renderItinerary();
            showToast('Nom de la journée enregistré');
        }

        function generateDepartureChecklist() {
            const trip = getTrip(); if (!trip) return;
            if (!trip.tabChecklists) trip.tabChecklists = { itinerary: [], bagage: [], budget: [] };
            if (!trip.tabChecklists.itinerary) trip.tabChecklists.itinerary = [];
            const essentials = ['Vérifier passeport et conditions d’entrée','Télécharger billets et confirmations hors ligne','Vérifier assurance voyage et assistance','Prévenir la banque et vérifier les frais à l’étranger','Télécharger la carte de destination hors ligne','Prévoir adaptateur et chargeurs','Vérifier météo et adapter les tenues','Enregistrer les adresses importantes et contacts d’urgence'];
            const existing = new Set(trip.tabChecklists.itinerary.map(x => (x.text||'').toLowerCase()));
            let added = 0; essentials.forEach((text, i) => { if (!existing.has(text.toLowerCase())) { trip.tabChecklists.itinerary.push({id:Date.now()+i,text,done:false}); added++; } });
            saveState(); renderTabChecklists(); showToast(added ? `${added} tâches ajoutées à la checklist` : 'Checklist déjà complète');
        }

        function addNewDay() {
            const trip = getTrip();
            const nextNum = Object.keys(trip.daysMeta).length + 1;
            trip.daysMeta[nextNum] = { title: `Jour ${nextNum} • Programme`, date: trip.startDate ? addDaysToISO(trip.startDate, nextNum-1) : `Jour ${nextNum}` };
            trip.itinerary[nextNum] = [];
            selectedDay = nextNum;
            saveState();
            refreshTripUI();
            showToast(`Jour ${nextNum} ajouté`);
        }

        function toMinutes(value) { const m = String(value||'').match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1])*60+Number(m[2]) : 0; }

        function saveDayJournal(value) {
            const trip = getTrip();
            if (!trip) return;
            if (!trip.daysMeta) trip.daysMeta = {};
            if (!trip.daysMeta[selectedDay]) trip.daysMeta[selectedDay] = { title: `Jour ${selectedDay}`, date: '' };
            trip.daysMeta[selectedDay].journal = String(value || '').slice(0, 5000);
            saveState();
        }

        function renderItinerary() {
            const trip = getTrip();
            const meta = trip.daysMeta[selectedDay] || { title: `Jour ${selectedDay}`, date: '' };
            document.getElementById('current-day-title').textContent = meta.title;
            const journalInput = document.getElementById('day-journal-input');
            if (journalInput) journalInput.value = meta.journal || '';

            const steps = trip.itinerary[selectedDay] || [];
            const alertEl = document.getElementById('itinerary-conflict-alert');
            const timeCounts = {};
            steps.forEach(step => { if (step.time) timeCounts[step.time] = (timeCounts[step.time] || 0) + 1; });
            const duplicateTimes = Object.keys(timeCounts).filter(time => timeCounts[time] > 1);
            const outOfOrder = steps.some((step, index) => index > 0 && step.time && steps[index - 1].time && step.time < steps[index - 1].time);
            const timed = steps.filter(x => x.time);
            const tooTight = timed.some((x, i) => i > 0 && (toMinutes(x.time)-toMinutes(timed[i-1].time)) < (Number(timed[i-1].durationMinutes)||45));
            if (alertEl) {
                const warnings = [];
                if (duplicateTimes.length) warnings.push(`Plusieurs étapes sont prévues à ${duplicateTimes.join(', ')}.`);
                if (outOfOrder) warnings.push('L’ordre des horaires n’est pas chronologique. Pense à réorganiser les étapes.');
                if (tooTight && !outOfOrder) warnings.push('Certaines étapes sont trop rapprochées : vérifie le temps de visite et le trajet.');
                alertEl.textContent = warnings.join(' ');
                alertEl.classList.toggle('hidden', warnings.length === 0);
            }
            let dayTotalMins = 0;
            steps.forEach((s, idx) => {
                if (idx > 0) {
                    const m = computeAutoTransit(steps[idx - 1], s).match(/(\d+)\s*min/);
                    if (m) dayTotalMins += parseInt(m[1]);
                }
            });
            const daySpend = (trip.expenses || []).filter(e => String(e.day || '') === `Jour ${selectedDay}`).reduce((sum,e) => sum + (Number(e.amountEur)||0), 0);
            const linkedCount = (trip.reservations || []).filter(r => (r.date && r.date === meta.date) || (r.linkedStepId && steps.some(st => String(st.id)===String(r.linkedStepId)))).length;
            document.getElementById('current-day-date').textContent = `${meta.date && /^\d{4}-\d{2}-\d{2}$/.test(meta.date) ? prettyDate(meta.date) + ' • ' : ''}${pluralize(steps.length, 'étape')} • ${daySpend.toFixed(0)} € dépensés • ${linkedCount} réservation(s)`;

            const container = document.getElementById('itinerary-timeline');
            const originEl = document.getElementById('alba-day-origin');
            if (originEl) {
                const previousDay = Number(selectedDay)-1;
                const previous = previousDay > 0 ? (trip.itinerary[previousDay] || []).slice(-1)[0] : null;
                originEl.classList.toggle('hidden', !previous);
                if (previous) originEl.innerHTML = '<i data-lucide="map-pin"></i><div><small>Départ depuis la dernière étape de la veille</small><strong>'+escapeHtml(previous.title || previous.address || 'Lieu précédent')+'</strong></div>';
                lucide.createIcons();
            }
            if (!document.getElementById('tab-itineraire').classList.contains('hidden')) loadDayWeather(false);

            if (!steps.length) {
                container.innerHTML = `<div class="bg-white rounded-2xl p-6 border border-borderSubtle text-center ml-2 text-xs text-muted">Aucune étape prévue pour ce jour.</div>`;
                return;
            }

            container.innerHTML = steps.map((step, idx) => {
                const linkedReservation = (trip.reservations || []).find(r => String(r.linkedStepId) === String(step.id));
                let transitHtml = '';
                if (idx > 0) {
                    const prev = steps[idx - 1];
                    const transitLabel = computeAutoTransit(prev, step);
                    const origin = encodeURIComponent(prev.address || prev.title);
                    const dest = encodeURIComponent(step.address || step.title);
                    const mapsDirUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}`;

                    transitHtml = `
                        <div class="pl-4 py-1.5 flex items-center justify-between text-[11px] text-muted">
                            <div class="flex items-center gap-1.5">
                                <i data-lucide="car" class="w-3 h-3 text-sand"></i>
                                <span>${transitLabel}</span>
                                <a href="${mapsDirUrl}" target="_blank" class="text-sand font-semibold underline ml-1">Itinéraire Maps</a>
                            </div>
                            <button onclick="openEditTransitModal(${escapeHtml(JSON.stringify(step.id))})" class="text-muted hover:text-ink p-1" title="Modifier le trajet">
                                <i data-lucide="pencil" class="w-3 h-3"></i>
                            </button>
                        </div>
                    `;
                }

                return `
                    <div class="relative step-draggable-item" data-step-id="${escapeHtml(step.id)}">
                        ${transitHtml}
                        <div class="relative pl-4">
                        <div class="absolute -left-[13px] top-4 w-2.5 h-2.5 rounded-full bg-sand ring-4 ring-stoneBg"></div>
                        <div class="bg-white rounded-2xl p-3.5 border border-borderSubtle">
                            <div class="flex items-center justify-between mb-1 gap-2">
                                <div class="flex items-center gap-2 min-w-0">
                                    <button type="button" class="step-drag-handle shrink-0 w-7 h-8 rounded-lg bg-stoneBg text-muted flex items-center justify-center cursor-grab active:cursor-grabbing" style="touch-action:none" aria-label="Maintenir pour déplacer"><i data-lucide="grip-vertical" class="w-4 h-4"></i></button>
                                    <span class="text-xs font-bold text-ink">${escapeHtml(step.time)}</span>
                                </div>
                                <div class="flex items-center gap-1 flex-wrap justify-end">
                                    ${step.booked ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">Réservé ✓</span>` : ''}
                                    ${linkedReservation ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700">Réservation liée</span>` : ''}
                                    <span class="text-[10px] font-medium px-2 py-0.5 rounded-md bg-sandLight text-sand">${escapeHtml(step.tag || 'Étape')}</span>
                                    <button onclick="openAddStepModal(${escapeHtml(JSON.stringify(step.id))})" class="alba-icon-button" title="Modifier l’étape" aria-label="Modifier l’étape"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                                    <button onclick="removeItineraryStep(${escapeHtml(JSON.stringify(step.id))})" class="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-50" title="Retirer du programme" aria-label="Retirer du programme"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                                </div>
                            </div>
                            <h3 class="text-xs font-semibold text-ink">${escapeHtml(step.title)}</h3>
                            ${step.address ? `<a href="https://maps.google.com/?q=${encodeURIComponent(step.address)}" target="_blank" class="text-[11px] text-sand flex items-center gap-1 mt-1"><i data-lucide="map-pin" class="w-3 h-3"></i> ${escapeHtml(step.address)}</a>` : ''}
                            ${step.durationMinutes ? `<p class="text-[10px] text-muted mt-1">Durée prévue : ${step.durationMinutes >= 60 ? `${Math.floor(step.durationMinutes/60)} h${step.durationMinutes%60 ? ` ${step.durationMinutes%60} min` : ''}` : `${step.durationMinutes} min`}</p>` : ''}
                            <div class="flex items-center justify-between mt-2"><button onclick="openReservationForStep(${escapeHtml(JSON.stringify(step.id))})" class="text-[10px] font-semibold text-sand flex items-center gap-1"><i data-lucide="ticket" class="w-3 h-3"></i> Lier une réservation</button><span class="alba-step-order"><button type="button" onclick="moveItineraryStep(${escapeHtml(JSON.stringify(step.id))},-1)" aria-label="Déplacer vers le haut" ${idx===0?'disabled':''}><i data-lucide="chevron-up"></i></button><button type="button" onclick="moveItineraryStep(${escapeHtml(JSON.stringify(step.id))},1)" aria-label="Déplacer vers le bas" ${idx===steps.length-1?'disabled':''}><i data-lucide="chevron-down"></i></button></span></div>
                        </div>
                        </div>
                    </div>
                `;
            }).join('');
            lucide.createIcons();
            bindItineraryDrag(container);
        }

        function openReservationForStep(stepId) {
            const trip = getTrip(); const step = (trip.itinerary[selectedDay]||[]).find(x => String(x.id)===String(stepId)); if (!step) return;
            openReservationModal();
            document.getElementById('res-type').value = /restaurant|café|bar/i.test(step.tag+' '+step.title) ? 'Restaurant' : 'Activité';
            document.getElementById('res-name').value = step.title;
            document.getElementById('res-date').value = trip.daysMeta?.[selectedDay]?.date?.match(/^\d{4}-\d{2}-\d{2}$/) ? trip.daysMeta[selectedDay].date : '';
            document.getElementById('res-time').value = step.time || '';
            document.getElementById('res-location').value = step.address || '';
            window.albaReservationLinkedStepId = step.id;
        }

        let editingStepId = null;
        function openAddStepModal(stepId = null) {
            const trip = getTrip(); if (!trip || trip._albaRole === 'viewer') return;
            const step = stepId == null ? null : (trip.itinerary[selectedDay] || []).find(x => String(x.id) === String(stepId));
            if (stepId != null && !step) return;
            editingStepId = step?.id ?? null;
            document.getElementById('step-modal-title').textContent = step ? 'Modifier l’étape' : 'Ajouter une étape';
            document.getElementById('new-step-time').value = step?.time || '12:00';
            const tag = document.getElementById('new-step-tag');
            if (step?.tag && ![...tag.options].some(o=>o.value===step.tag)) tag.add(new Option(step.tag, step.tag));
            tag.value = step?.tag || 'Activités';
            document.getElementById('new-step-title').value = step?.title || '';
            document.getElementById('new-step-address').value = step?.address || '';
            document.getElementById('new-step-duration').value = step?.durationMinutes || '';
            document.getElementById('new-step-booked').value = String(!!step?.booked);
            document.getElementById('step-modal').classList.remove('hidden');
        }

        function openImportInspoModal() {
            const trip = getTrip();
            const first = trip.inspirations.find(i => i.status === 'unorganized');
            if (!first) {
                showToast('Toutes les idées sont déjà programmées');
                return;
            }
            openAssignModal(first.id);
            document.getElementById('assign-day-select').value = selectedDay;
        }

        function saveManualStep() {
            const trip = getTrip(); if (!trip || trip._albaRole === 'viewer') return;
            const time = document.getElementById('new-step-time').value || '12:00';
            const tag = document.getElementById('new-step-tag').value;
            const title = document.getElementById('new-step-title').value.trim();
            const address = document.getElementById('new-step-address').value.trim();
            const booked = document.getElementById('new-step-booked').value === 'true';
            const durationMinutes = Number(document.getElementById('new-step-duration').value) || 0;
            if (!title) return showToast('Indique le nom de l’étape');
            if (durationMinutes < 0 || durationMinutes > 1440) return showToast('Durée invalide');
            const steps = trip.itinerary[selectedDay] ||= [];
            const previous = steps.find(x => String(x.id) === String(editingStepId));
            const changedTime = !previous || previous.time !== time;
            if (previous) {
                if (previous.address !== address) { delete previous.lat; delete previous.lng; delete previous.lon; delete previous.coordinates; }
                Object.assign(previous,{ time, tag, title, address, booked, durationMinutes });
            } else {
                steps.push({ id: Date.now(), time, title, address, transit:'', booked, tag, durationMinutes });
            }
            if (changedTime) steps.sort((a,b)=>String(a.time||'99:99').localeCompare(String(b.time||'99:99')));
            editingStepId = null;
            saveState();
            closeModal('step-modal');
            refreshTripUI();
            showToast(previous ? 'Étape modifiée' : 'Étape enregistrée');
        }

        // --- BAGAGE : UNE SECTION DÉDIÉE PAR BAGAGE + POIDS À VIDE ---
        function openAddLuggageModal() {
            document.getElementById('lug-name').value = '';
            document.getElementById('lug-empty-weight').value = '';
            document.getElementById('lug-max-weight').value = '10';
            document.getElementById('luggage-modal').classList.remove('hidden');
        }

        function saveNewLuggage() {
            const trip = getTrip();
            const name = document.getElementById('lug-name').value.trim() || 'Nouveau bagage';
            const emptyWeight = parseFloat(document.getElementById('lug-empty-weight').value) || 0;
            const maxWeight = parseFloat(document.getElementById('lug-max-weight').value) || 10.0;

            trip.luggages.push({ id: 'bag-' + Date.now(), name, emptyWeight, maxWeight });
            closeModal('luggage-modal');
            saveState();
            renderGear();
            showToast(`Bagage "${name}" (${emptyWeight} kg à vide) créé`);
        }

        function deleteLuggage(bagId) {
            const trip = getTrip();
            if (trip.luggages.length <= 1) {
                showToast('Garde au moins un bagage');
                return;
            }
            trip.luggages = trip.luggages.filter(b => b.id !== bagId);
            const fallbackId = trip.luggages[0].id;
            trip.gearList.forEach(g => { if (g.bagId === bagId) g.bagId = fallbackId; });
            saveState();
            renderGear();
        }

        function renderGear() {
            const trip = getTrip();
            if (!trip.luggages || !trip.luggages.length) {
                trip.luggages = [{ id: 'bag-1', name: 'Valise Cabine', emptyWeight: 2.2, maxWeight: 10.0 }];
            }

            const bagSel = document.getElementById('gear-bag-select');
            bagSel.innerHTML = trip.luggages.map(b => `<option value="${b.id}">Dans : ${b.name}</option>`).join('');

            const emptyBagsTotal = trip.luggages.reduce((s, b) => s + (b.emptyWeight || 0), 0);
            const itemsTotal = trip.gearList.reduce((s, i) => s + (i.checked ? i.weight : 0), 0);
            const total = emptyBagsTotal + itemsTotal;
            const max = trip.luggages.reduce((s, b) => s + (b.maxWeight || 10), 0);

            const pct = Math.min((total / max) * 100, 100);
            const rem = (max - total).toFixed(2);

            document.getElementById('bag-total-weight').textContent = total.toFixed(2).replace('.', ',');
            document.getElementById('bag-max-label').textContent = `/ ${max.toFixed(1).replace('.', ',')} kg max`;
            document.getElementById('overview-weight-val').textContent = `${total.toFixed(2).replace('.', ',')} / ${max} kg`;
            document.getElementById('bag-progress-bar').style.width = `${pct}%`;
            document.getElementById('overview-weight-bar').style.width = `${pct}%`;

            const badge = document.getElementById('bag-status-badge');
            if (total > max) {
                badge.textContent = `+${Math.abs(rem).toFixed(2)} kg en trop`;
                badge.className = 'text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200';
            } else {
                badge.textContent = `${rem.replace('.', ',')} kg restants`;
                badge.className = 'text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
            }

            // Affichage DÉTAILLÉ PAR BAGAGE (Chaque valise/sac a sa propre carte avec jauge et liste de contenu)
            const container = document.getElementById('gear-by-bag-container');
            container.innerHTML = trip.luggages.map(bag => {
                const bagItems = trip.gearList.filter(i => (i.bagId || trip.luggages[0].id) === bag.id);
                const checkedWeight = bagItems.reduce((s, i) => s + (i.checked ? i.weight : 0), 0);
                const bagTotalW = (bag.emptyWeight || 0) + checkedWeight;
                const bagPct = Math.min((bagTotalW / (bag.maxWeight || 10)) * 100, 100);

                return `
                    <div class="bg-white rounded-2xl p-4 border border-borderSubtle space-y-3">
                        <div class="flex items-start justify-between">
                            <div>
                                <div class="flex items-center gap-2">
                                    <i data-lucide="briefcase" class="w-4 h-4 text-sand"></i>
                                    <h3 class="text-sm font-bold text-ink">${bag.name}</h3>
                                </div>
                                <p class="text-[11px] text-muted mt-0.5">Poids à vide : ${bag.emptyWeight.toFixed(2)} kg • Contenu : ${checkedWeight.toFixed(2)} kg</p>
                            </div>
                            <div class="flex items-center gap-2">
                                <span class="text-xs font-bold font-mono text-ink bg-stoneBg px-2.5 py-1 rounded-lg border border-borderSubtle">${bagTotalW.toFixed(2)} / ${bag.maxWeight} kg</span>
                                ${trip.luggages.length > 1 ? `<button onclick="deleteLuggage('${bag.id}')" class="text-muted hover:text-red-500 p-1"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
                            </div>
                        </div>

                        <div class="w-full h-1.5 bg-stoneBg rounded-full overflow-hidden">
                            <div class="h-full ${bagTotalW > bag.maxWeight ? 'bg-red-500' : 'bg-sand'} rounded-full transition-all duration-300" style="width: ${bagPct}%"></div>
                        </div>

                        <div class="divide-y divide-stoneBg pt-1">
                            ${bagItems.length ? bagItems.map(item => `
                                <div class="flex items-center justify-between py-2">
                                    <label class="flex items-center gap-2.5 cursor-pointer flex-1">
                                        <input type="checkbox" ${item.checked ? 'checked' : ''} onchange="toggleGear(${item.id})" class="w-4 h-4 accent-zinc-900 rounded">
                                        <div>
                                            <span class="text-xs block ${item.checked ? 'text-ink font-medium' : 'text-muted line-through'}">${item.name}</span>
                                            <span class="text-[10px] text-sand">${item.category}</span>
                                        </div>
                                    </label>
                                    <div class="flex items-center gap-2">
                                        <span class="text-[11px] text-muted font-mono">${item.weight.toFixed(2)} kg</span>
                                        <button onclick="deleteGearItem(${item.id})" class="text-muted hover:text-red-500"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
                                    </div>
                                </div>
                            `).join('') : `<p class="text-[11px] text-muted py-2 text-center">Aucun article dans ce bagage.</p>`}
                        </div>
                    </div>
                `;
            }).join('');
            lucide.createIcons();
        }

        function toggleGear(id) {
            const trip = getTrip();
            const item = trip.gearList.find(i => i.id === id);
            if (item) item.checked = !item.checked;
            saveState();
            renderGear();
        }

        function deleteGearItem(id) {
            const trip = getTrip();
            trip.gearList = trip.gearList.filter(i => i.id !== id);
            saveState();
            renderGear();
        }

        function addGearItem() {
            const trip = getTrip();
            const name = document.getElementById('gear-name-input').value.trim();
            const weight = parseFloat(document.getElementById('gear-weight-input').value) || 0.20;
            const category = document.getElementById('gear-cat-select').value;
            const bagId = document.getElementById('gear-bag-select').value || trip.luggages[0]?.id;
            if (!name) return;
            trip.gearList.push({ id: Date.now(), bagId, category, name, weight, checked: true });
            document.getElementById('gear-name-input').value = '';
            document.getElementById('gear-weight-input').value = '';
            saveState();
            renderGear();
        }

        function saveCurrentBagAsTemplate() {
            const trip = getTrip();
            if (!trip.gearList.length) return;
            state.templates.push({
                id: 'tpl-' + Date.now(),
                name: `Modèle • ${trip.title}`,
                items: trip.gearList.map(i => ({ category: i.category, name: i.name, weight: i.weight }))
            });
            saveState();
            renderHome();
            showToast('Checklist enregistrée comme modèle');
        }

        function openTemplatesModal() {
            const body = document.getElementById('templates-list-body');
            body.innerHTML = state.templates.map(t => `
                <div data-tpl-id="${t.id}" class="tpl-card-item long-press-hint bg-stoneBg p-3.5 rounded-2xl border border-borderSubtle flex items-center justify-between">
                    <div>
                        <p class="text-xs font-semibold text-ink">${t.name}</p>
                        <p class="text-[11px] text-muted mt-0.5">${pluralize(t.items.length, 'article')} • ${t.items.reduce((s, i) => s + i.weight, 0).toFixed(2)} kg</p>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <button onclick="renameTemplate('${t.id}')" class="p-1.5 bg-white rounded-lg border border-borderSubtle text-muted hover:text-ink" title="Renommer"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                        <button onclick="deleteTemplate('${t.id}')" class="p-1.5 bg-white rounded-lg border border-borderSubtle text-muted hover:text-red-500" title="Supprimer"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                    </div>
                </div>
            `).join('');

            body.querySelectorAll('.tpl-card-item').forEach(el => {
                bindLongPress(el, () => renameTemplate(el.dataset.tplId));
            });

            document.getElementById('templates-modal').classList.remove('hidden');
            lucide.createIcons();
        }

        function renameTemplate(tplId) {
            const tpl = state.templates.find(t => t.id === tplId);
            if (!tpl) return;
            const nextName = prompt('Renommer ce modèle de checklist :', tpl.name);
            if (nextName && nextName.trim()) {
                tpl.name = nextName.trim();
                saveState();
                openTemplatesModal();
                renderHome();
                showToast('Modèle renommé');
            }
        }

        function deleteTemplate(tplId) {
            state.templates = state.templates.filter(t => t.id !== tplId);
            saveState();
            openTemplatesModal();
            renderHome();
            showToast('Modèle supprimé');
        }

        // --- BUDGET (AVEC CB / ESPÈCES, INTERACTIVITÉ & TRI) ---
        function setBudgetChartMode(mode) {
            if(mode!==budgetChartMode)expenseCategoryFilter=null;
            budgetChartMode = mode;
            expenseCategoryFilter = null;
            const btnCat = document.getElementById('chart-mode-cat');
            const btnDay = document.getElementById('chart-mode-day');
            if (mode === 'category') {
                btnCat.className = 'px-2.5 py-1 rounded-md bg-white text-ink shadow-2xs transition';
                btnDay.className = 'px-2.5 py-1 rounded-md text-muted transition';
            } else {
                btnDay.className = 'px-2.5 py-1 rounded-md bg-white text-ink shadow-2xs transition';
                btnCat.className = 'px-2.5 py-1 rounded-md text-muted transition';
            }
            renderBudget();
        }

        function toggleExpenseCategoryFilter(catLabel) {
            expenseCategoryFilter = expenseCategoryFilter === catLabel ? null : catLabel;
            renderBudget();
        }

        function clearExpenseCategoryFilter() {
            expenseCategoryFilter = null;
            renderBudget();
        }

        function toggleExpCurrency() {
            const trip = getTrip();
            expCurrency = expCurrency === 'EUR' ? trip.currency : 'EUR';
            document.getElementById('exp-currency-toggle').textContent = expCurrency;
        }

        function getTripPeople(trip = getTrip()) { return ['Moi', ...(trip.companions || [])]; }
        function renderExpenseSplitPicker() {
            const trip = getTrip(); const people = getTripPeople(trip);
            const wrap = document.getElementById('expense-split-picker');
            if (!wrap) return;
            wrap.classList.toggle('hidden', people.length < 2);
            if (selectedExpenseParticipants === null) selectedExpenseParticipants = [...people];
            selectedExpenseParticipants = selectedExpenseParticipants.filter(p => people.includes(p));
            document.getElementById('expense-split-people').innerHTML = people.map(p => {
                const checked = selectedExpenseParticipants.includes(p);
                return `<button type="button" onclick="toggleExpenseParticipant(${escapeHtml(JSON.stringify(p))})" class="px-3 py-1.5 rounded-full border text-[10px] font-semibold ${checked ? 'bg-sandLight border-sand text-sand' : 'bg-white border-borderSubtle text-muted'}">${escapeHtml(p)}</button>`;
            }).join('');
        }
        function toggleExpenseParticipantEncoded(encodedPerson) { toggleExpenseParticipant(decodeURIComponent(encodedPerson)); }
        function toggleExpenseParticipant(person) {
            if (selectedExpenseParticipants.includes(person)) selectedExpenseParticipants = selectedExpenseParticipants.filter(p => p !== person);
            else selectedExpenseParticipants.push(person);
            renderExpenseSplitPicker();
        }
        function selectAllExpenseParticipants() { selectedExpenseParticipants = getTripPeople(); renderExpenseSplitPicker(); }

        function calculateTripBalances(trip=getTrip()) {
            const people=[...new Set(getTripPeople(trip).map(String))];
            const balances=Object.fromEntries(people.map(p=>[p,0]));
            for(const exp of (trip?.expenses||[])){
                const payer=people.includes(exp.paidBy)?exp.paidBy:'Moi';
                let participants=Array.isArray(exp.splitWith)&&exp.splitWith.length?[...new Set(exp.splitWith.filter(p=>people.includes(p)))]:people;
                if(!participants.length)participants=[payer];
                const amount=albaMoney(exp.amountEur);if(!Number.isFinite(amount)||amount<=0)continue;
                const cents=Math.round(amount*100),base=Math.floor(cents/participants.length),rest=cents%participants.length;
                balances[payer]+=cents;
                participants.forEach((p,i)=>balances[p]-=base+(i<rest?1:0));
            }
            for(const payment of (trip?.settlements||[])){
                if(!Object.prototype.hasOwnProperty.call(balances,payment.from)||!Object.prototype.hasOwnProperty.call(balances,payment.to))continue;
                const amount=albaMoney(payment.amount);if(!Number.isFinite(amount)||amount<=0)continue;
                const cents=Math.round(amount*100);balances[payment.from]+=cents;balances[payment.to]-=cents;
            }
            return Object.fromEntries(Object.entries(balances).map(([p,c])=>[p,c/100]));
        }

        function getSettlementSuggestions(trip=getTrip()){
            const items=Object.entries(calculateTripBalances(trip)).map(([name,v])=>({name,cents:Math.round(v*100)})).filter(x=>x.cents!==0);
            if(!items.length)return [];
            const settle=group=>{
                const debtors=group.filter(x=>x.cents<0).map(x=>({name:x.name,left:-x.cents})).sort((a,b)=>b.left-a.left);
                const creditors=group.filter(x=>x.cents>0).map(x=>({name:x.name,left:x.cents})).sort((a,b)=>b.left-a.left);
                const result=[];let i=0,j=0;
                while(i<debtors.length&&j<creditors.length){const d=debtors[i],c=creditors[j],amount=Math.min(d.left,c.left);if(amount>0)result.push({from:d.name,to:c.name,amount:amount/100});d.left-=amount;c.left-=amount;if(!d.left)i++;if(!c.left)j++;}
                return result;
            };
            // Exact minimum: maximize disjoint zero-sum groups. Above 12 active balances, use bounded greedy.
            if(items.length>12)return settle(items);
            const size=1<<items.length,sums=new Float64Array(size),zero=[];
            for(let mask=1;mask<size;mask++){const bit=mask&-mask;const idx=31-Math.clz32(bit);sums[mask]=sums[mask^bit]+items[idx].cents;if(sums[mask]===0)zero.push(mask);}
            const memo=new Map([[0,[]]]);
            function best(mask){if(memo.has(mask))return memo.get(mask);const first=mask&-mask;let out=[mask];for(const group of zero){if(group===mask||!(group&first)||(group&mask)!==group)continue;const tail=best(mask^group);if(tail.length+1>out.length)out=[group,...tail];}memo.set(mask,out);return out;}
            return best(size-1).flatMap(mask=>settle(items.filter((_,i)=>mask&(1<<i))));
        }

        function recordSettlement() {
            const trip = getTrip();if(!trip||trip._albaRole==='viewer')return; const from = document.getElementById('settlement-from').value; const to = document.getElementById('settlement-to').value;
            const amount = Number(document.getElementById('settlement-amount').value);
            if (!from || !to || from === to || !Number.isFinite(amount) || amount <= 0) { showToast('Vérifie le remboursement'); return; }
            trip.settlements = trip.settlements || []; trip.settlements.unshift({id:crypto.randomUUID(),from,to,amount,createdAt:Date.now()});
            document.getElementById('settlement-amount').value=''; saveState(); renderBudget(); showToast('Remboursement enregistré');
        }
        function applySuggestedSettlement(index) {
            if(!getTrip()||getTrip()._albaRole==='viewer')return;
            const suggestion = getSettlementSuggestions()[index]; if (!suggestion) return;
            const trip = getTrip(); trip.settlements = trip.settlements || [];
            trip.settlements.unshift({id:crypto.randomUUID(),...suggestion,createdAt:Date.now()});
            saveState(); renderBudget(); showToast('Remboursement enregistré');
        }

        async function addExpense() {
            const trip = getTrip(); if(!trip||trip._albaRole==='viewer')return;
            const label = document.getElementById('exp-label').value.trim();
            const raw = albaMoney(document.getElementById('exp-amount').value);
            const category = document.getElementById('exp-category').value;
            const method = document.getElementById('exp-payment-method').value;
            const day = document.getElementById('exp-day-select').value;
            const paidBy = document.getElementById('exp-paid-by').value;
            const note = document.getElementById('exp-note')?.value.trim() || '';

            if (!label || isNaN(raw) || raw <= 0) { showToast('Ajoute un libellé et un montant valide'); return; }
            const rateUsed = expCurrency === 'EUR' ? 1 : Number(trip.rate);
            const amountEur = Math.round((raw / rateUsed)*100)/100;
            if(!Number.isFinite(amountEur)||amountEur<=0) return showToast('Vérifie le taux de change');

            const people = getTripPeople(trip);
            const splitWith = people.length > 1 ? [...(selectedExpenseParticipants || people)] : ['Moi'];
            if (!splitWith.length) { showToast('Sélectionne au moins une personne'); return; }
            const entry={ id: Date.now(), label, amountEur, category, method, day, paidBy, note, splitWith, createdAt: Date.now(),originalAmount:raw,originalCurrency:expCurrency,rateUsed,rateMode:expCurrency==='EUR'?'EUR':albaRates(trip).mode };
            trip.expenses.unshift(entry);
            const submit=document.getElementById('add-expense-btn');
            submit.disabled=true;
            const committed=saveState()&&await pendingWrite;
            submit.disabled=false;
            if(!committed){trip.expenses=trip.expenses.filter(x=>x!==entry);return;}
            if(getTrip()?.id!==trip.id)return; 
            selectedExpenseParticipants = [...people];
            document.getElementById('exp-label').value = '';
            document.getElementById('exp-amount').value = '';
            if(document.getElementById('exp-note')) document.getElementById('exp-note').value = '';
            renderBudget();
            if(document.getElementById('alba-expense-add-modal'))closeModal('alba-expense-add-modal');
            showToast(isProtectedLocalTrip(trip)||storageMode==='local'?'Dépense enregistrée sur cet appareil':'Dépense ajoutée');
        }

        function editExpense(id) {
            const trip = getTrip(); if(!trip||trip._albaRole==='viewer')return;
            const expense = (trip.expenses || []).find(e => String(e.id) === String(id));
            if (!expense) return;
            window.albaEditingExpenseId = expense.id;
            document.getElementById('edit-exp-label').value = expense.label || '';
            document.getElementById('edit-exp-amount').value = Number(expense.amountEur || 0).toFixed(2);
            document.getElementById('edit-exp-note').value = expense.note || '';
            document.getElementById('edit-exp-method').value = expense.method || 'CB';
            document.getElementById('edit-exp-category').innerHTML = EXPENSE_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('');
            document.getElementById('edit-exp-category').value = expense.category || 'Autre';
            document.getElementById('edit-exp-day').innerHTML = Object.keys(trip.daysMeta || {}).map(d => `<option value="Jour ${d}">Jour ${d}</option>`).join('');
            document.getElementById('edit-exp-day').value = expense.day || 'Jour 1';
            const people = getTripPeople(trip);
            document.getElementById('edit-exp-paid-by').innerHTML = people.map(p => `<option value="${p}">${p}</option>`).join('');
            document.getElementById('edit-exp-paid-by').value = people.includes(expense.paidBy) ? expense.paidBy : 'Moi';
            document.getElementById('expense-edit-modal').classList.remove('hidden');
            lucide.createIcons();
        }

        function saveExpenseEdit() {
            const trip = getTrip(); if(!trip||trip._albaRole==='viewer')return;
            const expense = (trip.expenses || []).find(e => String(e.id) === String(window.albaEditingExpenseId));
            if (!expense) return;
            const label = document.getElementById('edit-exp-label').value.trim();
            const amount = Number(String(document.getElementById('edit-exp-amount').value).replace(',', '.'));
            if (!label || !Number.isFinite(amount) || amount <= 0) { showToast('Vérifie le libellé et le montant'); return; }
            expense.label = label;
            const oldAmount=expense.amountEur;expense.amountEur=Math.round(amount*100)/100;
            if(Number(oldAmount)!==expense.amountEur){expense.originalAmount=expense.amountEur;expense.originalCurrency='EUR';expense.rateUsed=1;expense.rateMode='EUR';}
            expense.category = document.getElementById('edit-exp-category').value;
            expense.day = document.getElementById('edit-exp-day').value;
            expense.method = document.getElementById('edit-exp-method').value;
            expense.paidBy = document.getElementById('edit-exp-paid-by').value;
            expense.note = document.getElementById('edit-exp-note').value.trim();
            saveState();
            closeModal('expense-edit-modal');
            renderBudget();
            showToast('Dépense mise à jour');
        }

        function exportBudgetCsv() {
            const trip = getTrip();
            if (!trip) return;
            const rows = [['Libellé','Montant EUR','Catégorie','Journée','Payé par','Paiement','Note','Montant saisi','Devise saisie','Taux utilisé','Type de taux']];
            (trip.expenses || []).forEach(e => rows.push([e.label,Number(e.amountEur||0).toFixed(2),e.category,e.day||'Jour 1',e.paidBy,e.method||'CB',e.note||'',e.originalAmount??'',e.originalCurrency??'',e.rateUsed??'',e.rateMode??'']));
            const csv = '\uFEFF' + rows.map(row => row.map(value => '"' + String(value ?? '').replace(/^[=+@-](?=\D)/,match=>"'"+match).replace(/"/g,'""') + '"').join(';')).join('\r\n');
            const blob = new Blob([csv],{type:'text/csv;charset=utf-8;'});
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url; link.download = `ALBA-Budget-${(trip.title||'Voyage').replace(/[^a-z0-9_-]+/gi,'-')}.csv`;
            document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
            showToast('Export du budget prêt');
        }

        function deleteExpense(id) {
            const trip = getTrip(); if(!trip||trip._albaRole==='viewer')return;
            trip.expenses = trip.expenses.filter(e => String(e.id) !== String(id));
            saveState();
            renderBudget();
        }

        function renderBudget() {
            const trip = getTrip();
            if (!trip) return;
            const totals=albaBudgetTotals(trip);
            const spent=totals.spent, rem=totals.remaining, pct=totals.pct;
            document.getElementById('budget-balance-label').textContent = rem < 0 ? 'Budget dépassé' : 'Reste disponible';
            const histCurrency=document.getElementById('budget-history-currency');
            const desired=histCurrency.value;
            histCurrency.replaceChildren(new Option('EUR','EUR'));
            if (trip.currency && trip.currency!=='EUR') histCurrency.add(new Option(trip.currency,trip.currency));
            histCurrency.value=[...histCurrency.options].some(o=>o.value===desired)?desired:'EUR';
            const historyMoney = value => ((Number(value)||0)*(histCurrency.value==='EUR'?1:(Number(trip.rate)||1))).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(histCurrency.value==='EUR'?'€':histCurrency.value);

            document.getElementById('budget-total-label').textContent='Total : '+totals.total.toLocaleString('fr-FR',{maximumFractionDigits:2})+' €';
            document.getElementById('budget-remaining').textContent = `${rem.toFixed(2).replace('.', ',')} €`;
            document.getElementById('budget-remaining-local').textContent = `≈ ${Math.round(rem * trip.rate).toLocaleString('fr-FR')} ${trip.currency}`;
            document.getElementById('budget-spent').textContent = `${spent.toFixed(2).replace('.', ',')} €`;
            document.getElementById('budget-bar').style.width = `${pct}%`;
            document.getElementById('budget-per-day').textContent = `~${Math.max(0, Math.round(rem / (trip.duration || 1)))} € / jour`;
            document.getElementById('overview-budget-val').textContent = rem >= 0 ? `${Math.round(rem).toLocaleString('fr-FR')} € restants` : `${Math.round(Math.abs(rem)).toLocaleString('fr-FR')} € dépassés`;
            document.getElementById('overview-budget-sub').textContent = '';
            const spentKpi = document.getElementById('budget-kpi-spent');
            const plannedKpi = document.getElementById('budget-kpi-planned');
            const averageKpi = document.getElementById('budget-kpi-average');
            if (spentKpi) spentKpi.textContent = spent.toLocaleString('fr-FR',{maximumFractionDigits:0}) + ' €';
            if (plannedKpi) plannedKpi.textContent = totals.total.toLocaleString('fr-FR',{maximumFractionDigits:2}) + ' €';
            if (averageKpi) averageKpi.textContent = (spent / Math.max(1, Number(trip.duration)||1)).toLocaleString('fr-FR',{maximumFractionDigits:0}) + ' €';
            const cardTotal=totals.card,cashTotal=totals.cash;
            const cardEl=document.getElementById('budget-card-total'), cashEl=document.getElementById('budget-cash-total'), countEl=document.getElementById('budget-expense-count');
            if(cardEl) cardEl.textContent=cardTotal.toLocaleString('fr-FR',{maximumFractionDigits:2})+' €';
            if(cashEl) cashEl.textContent=cashTotal.toLocaleString('fr-FR',{maximumFractionDigits:2})+' €';
            if(countEl) countEl.textContent=String(trip.expenses.length);
            const averageInline=document.getElementById('budget-average-inline');if(averageInline)averageInline.textContent=(spent/Math.max(1,Number(trip.duration)||1)).toLocaleString('fr-FR',{maximumFractionDigits:2})+' €/j';
            const overviewSpent = document.getElementById('overview-spent-val');
            if (overviewSpent) overviewSpent.textContent = spent.toLocaleString('fr-FR',{maximumFractionDigits:0}) + ' € dépensés';

            const daySel = document.getElementById('exp-day-select');
            const priorDay = daySel.value;
            daySel.innerHTML = Object.keys(trip.daysMeta).map(d => `<option value="Jour ${d}">Jour ${d}</option>`).join('');

            if ([...daySel.options].some(o=>o.value===priorDay)) daySel.value=priorDay;
            const paidSel = document.getElementById('exp-paid-by');
            const priorPayer = paidSel.value;
            paidSel.replaceChildren(...getTripPeople(trip).map(c=>new Option('Payé par '+c,c)));
            if ([...paidSel.options].some(o=>o.value===priorPayer)) paidSel.value=priorPayer;

            const people = getTripPeople(trip);
            const splitCard = document.getElementById('split-balance-card');
            const settlementPanel = document.getElementById('settlement-panel');
            renderExpenseSplitPicker();
            if (people.length > 1) {
                splitCard.classList.remove('hidden'); settlementPanel.classList.remove('hidden');
                const balances = calculateTripBalances(trip);
                document.getElementById('split-balance-details').innerHTML = people.map(person => {
                    const diff = balances[person] || 0;
                    if (Math.abs(diff) < 0.01) return `<p>• <strong>${person}</strong> est à l’équilibre</p>`;
                    return diff > 0 ? `<p>• <strong>${person}</strong> doit recevoir <span class="font-bold text-emerald-700">+${diff.toFixed(2)} €</span></p>` : `<p>• <strong>${person}</strong> doit rembourser <span class="font-bold text-sand">${Math.abs(diff).toFixed(2)} €</span></p>`;
                }).join('');
                const fromSel = document.getElementById('settlement-from'), toSel = document.getElementById('settlement-to');
                const oldFrom=fromSel.value, oldTo=toSel.value;
                fromSel.innerHTML = people.map(p=>`<option value="${p}">${p} rembourse</option>`).join('');
                toSel.innerHTML = people.map(p=>`<option value="${p}">${p} reçoit</option>`).join('');
                if (people.includes(oldFrom)) fromSel.value=oldFrom; if (people.includes(oldTo)) toSel.value=oldTo; else if (people.length>1) toSel.value=people[1];
                const suggestions = getSettlementSuggestions(trip);
                document.getElementById('settlement-suggestions').innerHTML = suggestions.length ? suggestions.map((x,i)=>`<div class="flex items-center justify-between bg-stoneBg rounded-xl px-3 py-2"><p class="text-[11px] text-ink"><strong>${x.from}</strong> → <strong>${x.to}</strong><br><span class="text-muted">${x.amount.toFixed(2)} € à rembourser</span></p><button onclick="applySuggestedSettlement(${i})" class="text-[10px] font-semibold text-sand px-2 py-1 rounded-lg border border-sand/30">Enregistrer</button></div>`).join('') : `<p class="text-[10px] text-muted">Aucun remboursement en attente.</p>`;
                const history = trip.settlements || [];
                document.getElementById('settlement-history').innerHTML = history.length ? `<p class="text-[10px] font-semibold text-muted mt-2">Remboursements enregistrés</p>` + history.map(x=>`<p class="text-[10px] text-muted">${x.from} a remboursé ${x.to} : ${Number(x.amount).toFixed(2)} €</p>`).join('') : '';
            } else { splitCard.classList.add('hidden'); settlementPanel.classList.add('hidden'); }

            const chartEl = document.getElementById('budget-chart-container');
            const colors=['#bd593d','#d59b3a','#55667b','#93766a','#427f79','#b86e91','#9b9c46','#7986a6','#db8867','#597f93','#b59cba','#777c84'];
            const grouping=new Map();
            for(const e of trip.expenses) {
                const label=budgetChartMode==='category' ? (e.category||'Autre') : (e.day||'Jour 1');
                grouping.set(label,(grouping.get(label)||0)+Math.round((albaMoney(e.amountEur)||0)*100)/100);
            }
            const rows=[...grouping].map(([label,val])=>({label,val})).filter(r=>r.val>0);
            rows.sort(budgetChartMode==='category'?(a,b)=>b.val-a.val:(a,b)=>a.label.localeCompare(b.label,'fr',{numeric:true}));
            if(!rows.length) chartEl.innerHTML='<div class="alba-empty-chart"><i data-lucide="chart-pie"></i><p>Aucune dépense enregistrée</p></div>';
            else {
                let pos=0;
                const total=rows.reduce((sum,r)=>sum+r.val,0);
                const segments=rows.map((r,i)=>{const start=pos;pos+=r.val/total*100;return colors[i%colors.length]+' '+start+'% '+pos+'%';});
                const donut=budgetChartMode==='category'?'<div class="alba-donut" role="img" aria-label="Répartition des dépenses" style="--donut-gradient:conic-gradient('+segments.join(',')+')"><div><small>Dépensé</small><strong>'+escapeHtml(historyMoney(spent))+'</strong></div></div>':'';
                const max=Math.max(...rows.map(r=>r.val));
                chartEl.innerHTML=donut+'<div class="alba-chart-legend">'+rows.map((r,i)=>{
                    const pct=Math.round(r.val/total*100),selected=expenseCategoryFilter===r.label;
                    return '<button type="button" class="alba-chart-row'+(selected?' is-selected':'')+'" data-budget-filter="'+escapeHtml(r.label)+'" aria-pressed="'+selected+'"><span class="alba-chart-dot" style="background:'+colors[i%colors.length]+'"></span><span class="alba-chart-label">'+escapeHtml(r.label)+(budgetChartMode==='day'?'<span class="alba-day-bar" style="--bar:'+r.val/max*100+'%;--bar-color:'+colors[i%colors.length]+'"></span>':'')+'</span><strong>'+escapeHtml(historyMoney(r.val))+'</strong><small>'+pct+' %</small></button>';
                }).join('')+'</div>';
                if(donut)window.albaRing?.(chartEl,rows,colors,total,historyMoney);
                chartEl.querySelectorAll('[data-budget-filter]').forEach(b=>b.onclick=()=>toggleExpenseCategoryFilter(b.dataset.budgetFilter));
            }

            const clearBtn = document.getElementById('clear-exp-filter-btn');
            if (expenseCategoryFilter) {
                clearBtn.classList.remove('hidden');
                clearBtn.textContent = `${expenseCategoryFilter} ×`;
            } else {
                clearBtn.classList.add('hidden');
            }

            let list = [...trip.expenses];
            const methodFilter=document.getElementById('budget-method-filter').value;
            if(methodFilter!=='all')list=list.filter(e=>(e.method||'CB')===methodFilter);
            if (expenseCategoryFilter) {
                list = list.filter(e => (e.category||'Autre') === expenseCategoryFilter || (e.day || 'Jour 1') === expenseCategoryFilter);
            }
            const searchTerm = (document.getElementById('budget-search')?.value || '').trim().toLocaleLowerCase('fr-FR');
            if (searchTerm) list = list.filter(e => [e.label,e.category,e.day,e.paidBy,e.method,e.note].some(v => String(v || '').toLocaleLowerCase('fr-FR').includes(searchTerm)));

            const sortMode = document.getElementById('exp-sort-select').value;
            if (sortMode === 'price_desc') list.sort((a, b) => b.amountEur - a.amountEur);
            else if (sortMode === 'price_asc') list.sort((a, b) => a.amountEur - b.amountEur);
            else if (sortMode === 'day') list.sort((a, b) => (a.day || '').localeCompare(b.day || '', 'fr', {numeric:true}));
            else if (sortMode === 'payer') list.sort((a, b) => (a.paidBy || '').localeCompare(b.paidBy || ''));
            else if (sortMode === 'method') list.sort((a, b) => (a.method || 'CB').localeCompare(b.method || 'CB'));
            else if (sortMode === 'oldest') list.sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0));
            else list.sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));

            document.getElementById('expenses-list').innerHTML = list.length ? list.map(exp => {
                const methodBadge = exp.method === 'Espèces' ? '💵 Espèces' : '💳 CB';
                return `
                    <div class="alba-expense-card bg-white rounded-2xl p-3 border border-borderSubtle">
                        <div class="min-w-0">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <p class="text-xs font-semibold text-ink">${escapeHtml(exp.label)}</p>
                                <span class="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-stoneBg border border-borderSubtle text-ink">${methodBadge}</span>
                            </div>
                            <p class="text-[10px] text-muted mt-0.5">${escapeHtml(exp.category)} • ${escapeHtml(exp.day || 'Jour 1')} • Payé par ${escapeHtml(exp.paidBy)}</p>
                            ${exp.note ? `<p class="text-[10px] text-muted mt-1">${escapeHtml(exp.note)}</p>` : ''}
                            <p class="text-[9px] text-muted">Partagé avec : ${escapeHtml((exp.splitWith || getTripPeople(trip)).join(', '))}</p>
                        </div>
                        <div class="flex items-center gap-2.5">
                            <span class="text-xs font-bold text-ink">−${escapeHtml(historyMoney(exp.amountEur))}</span>
                            <button onclick="editExpense(${escapeHtml(JSON.stringify(exp.id))})" class="text-muted hover:text-blue-500" aria-label="Modifier la dépense"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                            <button onclick="deleteExpense(${escapeHtml(JSON.stringify(exp.id))})" class="text-muted hover:text-red-500"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                        </div>
                    </div>
                `;
            }).join('') : `<p class="text-xs text-muted text-center py-4 bg-white rounded-2xl border border-borderSubtle">Aucune dépense dans cette sélection.</p>`;
            lucide.createIcons();
        }

        function escapePrintHtml(value) {
            return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        }
        function exportTripPdf() {
            const trip = getTrip(); if (!trip) return;
            const days = Object.keys(trip.daysMeta || {}).sort((a,b)=>Number(a)-Number(b));
            const itineraryHtml = days.map(day => {
                const meta = trip.daysMeta[day] || {};
                const steps = (trip.itinerary?.[day] || []).map(step => `<li><strong>${escapePrintHtml(step.time || '')} ${escapePrintHtml(step.title || step.name || '')}</strong><br><span>${escapePrintHtml(step.address || step.tag || '')}</span>${step.notes ? `<br>${escapePrintHtml(step.notes)}` : ''}</li>`).join('');
                return `<section><h3>Jour ${escapePrintHtml(day)} — ${escapePrintHtml(meta.title || '')}</h3><p class="muted">${escapePrintHtml(meta.date || '')}</p><ol>${steps || '<li>Aucune étape enregistrée</li>'}</ol></section>`;
            }).join('');
            const reservations = (trip.reservations || []).map(r=>`<li><strong>${escapePrintHtml(r.type)} — ${escapePrintHtml(r.name)}</strong> · ${escapePrintHtml(r.date || '')} ${escapePrintHtml(r.time || '')}<br>${escapePrintHtml(r.location || '')} · Réf. ${escapePrintHtml(r.reference || '')}</li>`).join('');
            const flights = (trip.flights || []).map(f=>`<li><strong>${escapePrintHtml(f.number || f.airline || 'Vol')}</strong> — ${escapePrintHtml(f.depCity || f.depIata || '')} → ${escapePrintHtml(f.arrCity || f.arrIata || '')} · ${escapePrintHtml(f.depDate || '')} ${escapePrintHtml(f.depTime || '')}</li>`).join('');
            const rentals = (trip.rentals || []).map(r=>`<li><strong>${escapePrintHtml(r.provider || r.name || 'Location')}</strong> — ${escapePrintHtml(r.pickup || r.pickupLocation || '')} · ${escapePrintHtml(r.startDate || '')}</li>`).join('');
            const expenses = (trip.expenses || []).map(e=>`<tr><td>${escapePrintHtml(e.label)}</td><td>${escapePrintHtml(e.category)}</td><td>${escapePrintHtml(e.paidBy)}</td><td>${Number(e.amountEur || 0).toFixed(2)} €</td></tr>`).join('');
            const totalSpent = (trip.expenses || []).reduce((sum,e)=>sum+Number(e.amountEur||0),0);
            const w = window.open('', '_blank');
            if (!w) return showToast('Autorise les fenêtres surgissantes pour exporter le PDF');
            w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${escapePrintHtml(trip.title)} — ALBA</title><style>body{font:12px/1.5 Arial,sans-serif;color:#242321;margin:32px;padding-top:58px}.pdf-nav{position:fixed;top:0;left:0;right:0;z-index:10;padding:12px 16px;background:rgba(250,250,250,.97);border-bottom:1px solid #e4e4e7;display:flex;align-items:center;gap:12px}.pdf-nav button{border:1px solid #ddd;background:white;border-radius:999px;padding:9px 14px;font-weight:600;color:#242321}.pdf-nav span{font-size:12px;color:#777}h1{font:28px Georgia;margin:0}h2{font:18px Georgia;border-bottom:1px solid #ddd;padding-bottom:6px;margin-top:28px}h3{font-size:14px;margin-bottom:4px}.muted{color:#777}section{break-inside:avoid}li{margin:5px 0}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:7px;border-bottom:1px solid #ddd}.cover{padding:18px;background:#f4eee5;border-radius:12px}@media print{body{margin:15mm}.no-print{display:none}}</style></head><body><nav class="pdf-nav no-print"><button type="button" onclick="window.close();if(!window.closed)history.back()">‹ Retour à ALBA</button><span>Balaye aussi vers la droite pour revenir</span></nav><div class="cover"><p style="letter-spacing:4px;color:#a66f57">ALBA</p><h1>${escapePrintHtml(trip.title)}</h1><p>${escapePrintHtml(trip.destination || '')} · ${escapePrintHtml(trip.duration || '')} jours</p><p class="muted">Carnet de voyage exporté le ${new Date().toLocaleDateString('fr-FR')}</p></div><h2>Réservations — vols</h2><ul>${flights || '<li>Aucun vol renseigné</li>'}</ul><h2>Locations de véhicule</h2><ul>${rentals || '<li>Aucune location renseignée</li>'}</ul><h2>Autres réservations</h2><ul>${reservations || '<li>Aucune autre réservation</li>'}</ul><h2>Itinéraire</h2>${itineraryHtml || '<p>Aucun itinéraire renseigné.</p>'}<h2>Budget</h2><p>Budget prévu : ${Number(trip.totalBudget||0).toFixed(2)} € · Dépenses enregistrées : ${totalSpent.toFixed(2)} € · Restant : ${(Number(trip.totalBudget||0)-totalSpent).toFixed(2)} €</p><table><thead><tr><th>Dépense</th><th>Catégorie</th><th>Payé par</th><th>Montant</th></tr></thead><tbody>${expenses || '<tr><td colspan="4">Aucune dépense</td></tr>'}</tbody></table><p class="muted">Document privé généré localement par ALBA.</p><script>let sx=0,sy=0;document.addEventListener("touchstart",e=>{sx=e.changedTouches[0].clientX;sy=e.changedTouches[0].clientY},{passive:true});document.addEventListener("touchend",e=>{const t=e.changedTouches[0];if(sx<55&&t.clientX-sx>70&&Math.abs(t.clientY-sy)<65){window.close();if(!window.closed)history.back()}},{passive:true});window.onload=()=>setTimeout(()=>window.print(),500)<\/script>


</body></html>`);
            w.document.close();
        }

        // --- COMPANIONS & SHARE/IMPORT ---
        async function openCompanionsModal() {
            document.getElementById('companions-modal').classList.remove('hidden');
            await renderCompanionsList();
            lucide.createIcons();
        }

        async function renderCompanionsList() {
            const trip = getTrip();
            if (!trip) return;
            const cloudList = document.getElementById('cloud-members-list');
            const localList = document.getElementById('companions-list-modal');
            const isOwner = !trip._albaRole || trip._albaRole === 'owner';
            if (cloudList) {
                if (storageMode !== 'hybrid' || !albaUserId) {
                    cloudList.innerHTML = '<p class="text-xs text-muted text-center py-3">Connecte-toi au cloud pour afficher les membres du voyage.</p>';
                } else {
                    cloudList.innerHTML = '<p class="text-xs text-muted text-center py-3">Chargement…</p>';
                    const { data: members, error } = await supabaseClient
                        .from('trip_members')
                        .select('user_id, role, display_name, last_seen_at, joined_at')
                        .eq('trip_id', trip.id)
                        .order('joined_at', { ascending: true });
                    if (error) {
                        console.error('Chargement des participants:', error);
                        cloudList.innerHTML = '<p class="text-xs text-red-500 py-2">Impossible de charger les participants. Réessaie.</p>';
                    } else {
                        const ownerRow = isOwner ? `
                            <div class="flex items-center justify-between bg-sandLight px-3.5 py-3 rounded-xl border border-sand/20">
                                <div><p class="text-xs font-semibold text-ink">Toi</p><p class="text-[10px] text-muted">Propriétaire du voyage</p></div>
                                <span class="text-[10px] font-semibold text-sand">Tous les droits</span>
                            </div>` : '';
                        const memberRows = (members || []).map(member => {
                            const name = escapePrintHtml(member.display_name || 'Participant');
                            const roleLabel = member.role === 'editor' ? 'Peut modifier' : 'Consultation uniquement';
                            const seen = member.last_seen_at
                                ? 'Vu le ' + new Date(member.last_seen_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
                                : 'N’a pas encore ouvert le voyage';
                            const controls = isOwner ? `
                                <div class="flex items-center gap-2 mt-2">
                                    <select aria-label="Droits de ${name}" onchange="changeTripMemberRole('${member.user_id}', this.value)" class="flex-1 bg-white text-[10px] text-ink rounded-lg px-2 py-2 border border-borderSubtle">
                                        <option value="editor" ${member.role === 'editor' ? 'selected' : ''}>Peut consulter et modifier</option>
                                        <option value="viewer" ${member.role === 'viewer' ? 'selected' : ''}>Consultation uniquement</option>
                                    </select>
                                    <button onclick="removeTripMember('${member.user_id}')" class="text-[10px] text-red-500 px-2 py-2">Retirer</button>
                                </div>` : `<p class="text-[10px] text-muted mt-1">${roleLabel}</p>`;
                            return `
                                <div class="bg-stoneBg px-3.5 py-3 rounded-xl border border-borderSubtle">
                                    <div class="flex items-center justify-between gap-2">
                                        <div class="min-w-0"><p class="text-xs font-semibold text-ink truncate">${name}</p><p class="text-[10px] text-muted">${escapePrintHtml(seen)}</p></div>
                                        <span class="shrink-0 text-[9px] font-semibold uppercase tracking-wide ${member.role === 'editor' ? 'text-emerald-700' : 'text-muted'}">${member.role === 'editor' ? 'Éditeur' : 'Lecteur'}</span>
                                    </div>
                                    ${controls}
                                </div>`;
                        }).join('');
                        cloudList.innerHTML = ownerRow + (memberRows || '<p class="text-xs text-muted text-center py-3">Aucun participant n’a encore rejoint ce voyage.</p>');
                    }
                }
            }
            if (localList) {
                localList.innerHTML = (trip.companions || []).length ? trip.companions.map(c => `
                    <div class="flex items-center justify-between bg-stoneBg px-3.5 py-2.5 rounded-xl border border-borderSubtle">
                        <span class="text-xs font-semibold text-ink">${escapePrintHtml(c)}</span>
                        <button onclick="removeCompanion('${String(c).replace(/\\/g, '\\\\').replace(/'/g, "\\\\'")}')" class="text-[11px] text-red-500">Retirer</button>
                    </div>
                `).join('') : '<p class="text-xs text-muted text-center py-2">Aucun compagnon manuel.</p>';
            }
        }

        async function changeTripMemberRole(userId, role) {
            const trip = getTrip();
            if (!trip || (trip._albaRole && trip._albaRole !== 'owner') || !['editor', 'viewer'].includes(role)) return;
            const { error } = await supabaseClient.rpc('set_trip_member_role', {
                p_trip_id: trip.id, p_user_id: userId, p_role: role
            });
            if (error) {
                console.error('Modification des droits:', error);
                showToast('Impossible de modifier les droits');
                await renderCompanionsList();
                return;
            }
            showToast(role === 'editor' ? 'Droits de modification accordés' : 'Accès limité à la consultation');
            await renderCompanionsList();
        }

        async function removeTripMember(userId) {
            const trip = getTrip();
            if (!trip || (trip._albaRole && trip._albaRole !== 'owner')) return;
            if (!window.confirm('Retirer cette personne du voyage ?')) return;
            const { error } = await supabaseClient.from('trip_members').delete()
                .eq('trip_id', trip.id).eq('user_id', userId);
            if (error) {
                console.error('Suppression du participant:', error);
                showToast('Impossible de retirer ce participant');
                return;
            }
            showToast('Participant retiré');
            await renderCompanionsList();
        }

        function addCompanion() {
            const trip = getTrip();
            const name = document.getElementById('new-companion-name').value.trim();
            if (!name || trip.companions.includes(name)) return;
            trip.companions.push(name);
            document.getElementById('new-companion-name').value = '';
            saveState();
            renderCompanionsList();
            refreshTripUI();
            refreshTripGroupMode().then(() => loadTripVotes()).catch(err=>console.warn('ALBA groupe:',err));
        }

        function removeCompanion(name) {
            const trip = getTrip();
            trip.companions = trip.companions.filter(c => c !== name);
            saveState();
            renderCompanionsList();
            refreshTripUI();
            refreshTripGroupMode().then(() => loadTripVotes()).catch(err=>console.warn('ALBA groupe:',err));
        }

        function openShareTripModal() {
            const trip = getTrip();
            document.getElementById('share-modal-title').textContent = 'Inviter sur ce voyage';
            document.getElementById('share-modal-desc').textContent = 'Crée un lien sécurisé à envoyer à tes compagnons. Il expire au bout de 7 jours et ne peut être utilisé qu’une fois.';
            document.getElementById('share-json-area').value = '';
            document.getElementById('share-json-area').classList.add('hidden');
            const isOwner = !trip._albaRole || trip._albaRole === 'owner';
            document.getElementById('share-modal-actions').innerHTML = isOwner ? `
                <div class="w-full space-y-3">
                    <label class="block text-[11px] font-semibold text-muted">Droits du compagnon</label>
                    <select id="invite-role-select" class="w-full bg-stoneBg text-xs text-ink rounded-xl px-3 py-3 border border-borderSubtle">
                        <option value="editor">Peut consulter et modifier</option>
                        <option value="viewer">Consultation uniquement</option>
                    </select>
                    <button onclick="createTripInvite()" class="w-full bg-ink text-white text-xs font-semibold py-3 rounded-xl">Créer le lien d’invitation</button>
                </div>` : `<p class="text-xs text-muted">Tu peux consulter ce voyage, mais seul son propriétaire peut inviter de nouveaux membres.</p>`;
            document.getElementById('share-modal').classList.remove('hidden');
        }

        function copyShareCode() {
            const area = document.getElementById('share-json-area');
            area.select();
            if (navigator.clipboard?.writeText) navigator.clipboard.writeText(area.value).then(() => showToast('Lien copié')).catch(() => showToast('Sélectionne et copie le lien'));
            else showToast('Sélectionne et copie le lien');
        }

        function openImportTripModal() {
            document.getElementById('share-modal-title').textContent = 'Importer un voyage';
            document.getElementById('share-modal-desc').textContent = 'Colle ici le code d’un voyage partagé :';
            document.getElementById('share-json-area').value = '';
            document.getElementById('share-json-area').classList.remove('hidden');
            document.getElementById('share-modal-actions').innerHTML = `
                <button onclick="confirmImportTrip()" class="w-full bg-sand text-white text-xs font-semibold py-3 rounded-xl">Importer dans Mes Voyages</button>
            `;
            document.getElementById('share-modal').classList.remove('hidden');
        }

        function confirmImportTrip() {
            try {
                const raw = document.getElementById('share-json-area')?.value?.trim() || '';
                if (!raw || raw.length > 5_000_000) throw new Error('Fichier vide ou trop volumineux');
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Format invalide');
                if (typeof parsed.title !== 'string' || !parsed.title.trim() || parsed.title.trim().length > 120) throw new Error('Titre invalide');
                const arrayFields = ['flights','inspirations','reservations','expenses','days','packingList','packingItems','budgetItems','notes','todos'];
                for (const key of arrayFields) {
                    if (Object.prototype.hasOwnProperty.call(parsed, key) && !Array.isArray(parsed[key])) throw new Error('Structure invalide : ' + key);
                }
                const sanitize = value => {
                    if (Array.isArray(value)) return value.map(sanitize);
                    if (value && typeof value === 'object') {
                        const clean = {};
                        for (const [key, child] of Object.entries(value)) {
                            if (['__proto__','prototype','constructor'].includes(key)) continue;
                            clean[key] = sanitize(child);
                        }
                        return clean;
                    }
                    return value;
                };
                const imported = sanitize(parsed);
                imported.title = imported.title.trim();
                imported.id = crypto.randomUUID();
                delete imported._albaOwnerId;
                delete imported._albaRole;
                if (!Array.isArray(state.trips)) state.trips = [];
                state.trips.unshift(imported);
                saveState();
                closeModal('share-modal');
                renderHome();
                showToast('Voyage importé');
            } catch (e) {
                console.warn('Import ALBA refusé :', e);
                showToast(e instanceof SyntaxError ? 'JSON invalide ou incomplet' : (e.message || 'Voyage invalide'));
            }
        }

        

        function openDocModal() {
            const trip = getTrip();
            const body = document.getElementById('doc-modal-body');
            if (!trip || !body) return;
            const items = [
                ...(trip.flights || []).filter(f => f.image).map(f => ({ title: `Vol ${f.number || ''}`, sub: `${f.depIata || ''} → ${f.arrIata || ''}`, image: f.image })),
                ...(trip.inspirations || []).filter(i => i.booked || i.image).map(i => ({ title: i.title || 'Justificatif', sub: i.address || i.category || '', image: i.image })),
                ...(trip.reservations || []).filter(r => r.url || r.reference).map(r => ({ title: r.name || 'Réservation', sub: [r.type, r.date ? new Date(r.date + 'T12:00:00').toLocaleDateString('fr-FR') : '', r.reference ? 'Réf. ' + r.reference : ''].filter(Boolean).join(' • '), url: r.url }))
            ];
            body.replaceChildren();
            if (!items.length) {
                const empty = document.createElement('p');
                empty.className = 'text-xs text-muted text-center py-4';
                empty.textContent = 'Aucun justificatif ou QR code enregistré. Ajoute un lien ou une référence à une réservation pour le retrouver ici.';
                body.appendChild(empty);
            } else {
                for (const item of items) {
                    const card = document.createElement('div');
                    card.className = 'bg-stoneBg p-3.5 rounded-2xl border border-borderSubtle flex items-center justify-between gap-3';
                    const textWrap = document.createElement('div');
                    textWrap.className = 'min-w-0';
                    const title = document.createElement('p');
                    title.className = 'text-xs font-semibold text-ink truncate';
                    title.textContent = String(item.title || 'Document');
                    const sub = document.createElement('p');
                    sub.className = 'text-[11px] text-muted mt-0.5';
                    sub.textContent = String(item.sub || 'Document de voyage');
                    textWrap.append(title, sub);
                    card.appendChild(textWrap);
                    if (item.image) {
                        const button = document.createElement('button');
                        button.type = 'button';
                        button.className = 'shrink-0 text-[11px] font-semibold bg-white px-2.5 py-1.5 rounded-xl border border-borderSubtle text-sand';
                        button.textContent = 'Ouvrir QR';
                        button.addEventListener('click', () => {
                            closeModal('doc-modal');
                            openQrViewer(String(item.title || 'Document'), String(item.image), String(item.sub || ''));
                        });
                        card.appendChild(button);
                    } else if (typeof item.url === 'string' && /^https?:\/\//i.test(item.url)) {
                        const link = document.createElement('a');
                        link.href = item.url;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        link.className = 'shrink-0 text-[11px] font-semibold bg-white px-2.5 py-1.5 rounded-xl border border-borderSubtle text-sand';
                        link.textContent = 'Ouvrir le lien';
                        card.appendChild(link);
                    } else {
                        const tag = document.createElement('span');
                        tag.className = 'shrink-0 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg';
                        tag.textContent = 'Référence enregistrée';
                        card.appendChild(tag);
                    }
                    body.appendChild(card);
                }
            }
            document.getElementById('doc-modal').classList.remove('hidden');
            loadTripFiles('document');
        }

        
        async function loadTripFiles(category) {
            const trip = getTrip();
            const targetId = category === 'photo' ? 'album-grid' : 'vault-files-list';
            const target = document.getElementById(targetId);
            if (!trip || !target) return;
            if (!albaUserId || storageMode !== 'hybrid') {
                target.innerHTML = '<p class="col-span-2 text-[10px] text-muted text-center py-3">Connecte-toi pour utiliser le coffre-fort et synchroniser tes souvenirs.</p>';
                return;
            }
            target.innerHTML = '<p class="col-span-2 text-[10px] text-muted text-center py-3">Chargement…</p>';
            const { data, error } = await supabaseClient.from('trip_files').select('id,category,storage_path,file_name,mime_type,size_bytes,created_at,uploaded_by').eq('trip_id', trip.id).eq('category', category).order('created_at', { ascending: false });
            if (error) {
                console.error('Chargement des fichiers ALBA:', error);
                target.innerHTML = '<p class="col-span-2 text-[10px] text-red-500 text-center py-3">Impossible de charger les fichiers.</p>';
                return;
            }
            window.albaTripFilesCache = (window.albaTripFilesCache || []).filter(x => x.category !== category);
            for (const file of (data || [])) {
                const { data: signed } = await supabaseClient.storage.from('alba-private-vault').createSignedUrl(file.storage_path, 300);
                window.albaTripFilesCache.push({ ...file, signedUrl: signed?.signedUrl || '' });
            }
            const files = window.albaTripFilesCache.filter(x => x.category === category);
            if (!files.length) {
                target.innerHTML = category === 'photo'
                    ? '<p class="col-span-2 text-[10px] text-muted text-center py-5">Ton album est encore vide. Ajoute les premières photos du voyage.</p>'
                    : '<p class="text-[10px] text-muted text-center py-3">Aucun document privé pour le moment.</p>';
                return;
            }
            if (category === 'photo') {
                target.innerHTML = files.map(file => `
                    <div class="relative rounded-xl overflow-hidden bg-stoneBg aspect-square">
                        ${file.signedUrl ? `<img src="${file.signedUrl}" alt="${escapePrintHtml(file.file_name)}" class="w-full h-full object-cover" loading="lazy">` : '<div class="p-3 text-[10px]">Aperçu indisponible</div>'}
                        <div class="absolute inset-x-0 bottom-0 bg-zinc-950/60 p-2 flex items-center justify-between gap-1"><span class="text-[9px] text-white truncate">${escapePrintHtml(file.file_name)}</span><button onclick="deleteTripFile('${file.id}')" class="text-white text-[10px] px-1.5">✕</button></div>
                    </div>`).join('');
            } else {
                target.innerHTML = files.map(file => `
                    <div class="flex items-center justify-between gap-2 bg-stoneBg border border-borderSubtle rounded-xl p-2.5">
                        <div class="min-w-0"><p class="text-[10px] font-semibold text-ink truncate">${escapePrintHtml(file.file_name)}</p><p class="text-[9px] text-muted">${(file.size_bytes / 1048576).toFixed(1)} Mo · ${new Date(file.created_at).toLocaleDateString('fr-FR')}</p></div>
                        <div class="flex items-center gap-2 shrink-0"><button onclick="openTripFile('${file.id}')" class="text-[10px] font-semibold text-sand">Ouvrir</button><button onclick="deleteTripFile('${file.id}')" class="text-[10px] text-red-500">✕</button></div>
                    </div>`).join('');
            }
        }

        async function handleVaultFileUpload(input, category) {
            const trip = getTrip();
            const files = Array.from(input.files || []);
            input.value = '';
            if (!trip || !files.length) return;
            if (!albaUserId || storageMode !== 'hybrid') return showToast('Connecte-toi pour enregistrer tes fichiers dans le cloud');
            const allowed = category === 'photo'
                ? ['image/jpeg','image/png','image/webp','image/heic','image/heif']
                : ['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
            for (const file of files) {
                if (!allowed.includes(file.type)) { showToast('Format non accepté : ' + file.name); continue; }
                if (file.size <= 0 || file.size > 250 * 1024 * 1024) { showToast('Fichier trop volumineux (250 Mo maximum)'); continue; }
                const safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-100);
                const folder = category === 'photo' ? 'photos' : 'documents';
                const path = `${trip.id}/${folder}/${albaUserId}/${crypto.randomUUID()}-${safeName}`;
                const { error: uploadError } = await supabaseClient.storage.from('alba-private-vault').upload(path, file, { contentType: file.type, upsert: false });
                if (uploadError) { console.error('Upload ALBA:', uploadError); showToast('Échec de l’envoi de ' + file.name); continue; }
                const { error: rowError } = await supabaseClient.from('trip_files').insert({
                    trip_id: trip.id, uploaded_by: albaUserId, category, storage_path: path,
                    file_name: file.name.slice(0, 180), mime_type: file.type, size_bytes: file.size
                });
                if (rowError) {
                    await supabaseClient.storage.from('alba-private-vault').remove([path]);
                    console.error('Index du fichier ALBA:', rowError);
                    showToast('Le fichier n’a pas pu être ajouté au coffre-fort');
                }
            }
            showToast(category === 'photo' ? 'Photos ajoutées à l’album' : 'Documents ajoutés au coffre-fort');
            await loadTripFiles(category);
        }

        async function openTripFile(id) {
            const file = (window.albaTripFilesCache || []).find(x => x.id === id);
            if (!file) return;
            if (file.signedUrl) { window.open(file.signedUrl, '_blank', 'noopener,noreferrer'); return; }
            const { data, error } = await supabaseClient.storage.from('alba-private-vault').createSignedUrl(file.storage_path, 60);
            if (error || !data?.signedUrl) return showToast('Impossible d’ouvrir ce fichier');
            window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
        }

        async function deleteTripFile(id) {
            const file = (window.albaTripFilesCache || []).find(x => x.id === id);
            if (!file || !window.confirm('Supprimer définitivement ce fichier du voyage ?')) return;
            const { error: storageError } = await supabaseClient.storage.from('alba-private-vault').remove([file.storage_path]);
            if (storageError) return showToast('Impossible de supprimer le fichier');
            const { error } = await supabaseClient.from('trip_files').delete().eq('id', id);
            if (error) return showToast('Fichier supprimé du stockage mais index à vérifier');
            await loadTripFiles(file.category);
            showToast('Fichier supprimé');
        }

        function openAlbumModal() {
            document.getElementById('album-modal').classList.remove('hidden');
            loadTripFiles('photo');
            lucide.createIcons();
        }

        // --- ALBA AI TRIP PLANNER ---
        function openAiPlannerModal() {
            const trip = getTrip();
            if (!trip) return;
            const select = document.getElementById('ai-planner-day');
            select.innerHTML = Object.keys(trip.daysMeta || {}).map(day => `<option value="${day}">Jour ${day} · ${escapePrintHtml(trip.daysMeta[day].title || '')}</option>`).join('');
            select.value = String(selectedDay || 1);
            document.getElementById('ai-planner-answer').textContent = 'Choisis une action pour obtenir une proposition adaptée à ton voyage.';
            document.getElementById('ai-planner-status').textContent = '';
            document.getElementById('ai-planner-modal').classList.remove('hidden');
            lucide.createIcons();
        }

        function runAlbaAssistant(task) {
            const trip = getTrip();
            if (!trip) return;
            const day = Number(document.getElementById('ai-planner-day').value || 1);
            const status = document.getElementById('ai-planner-status');
            const answer = document.getElementById('ai-planner-answer');
            const steps = [...((trip.itinerary || {})[day] || [])];
            const ideas = (trip.inspirations || []).filter(item =>
                item.status !== 'planned' && (item.assignedDay == null || Number(item.assignedDay) === day)
            );
            const dayTitle = trip.daysMeta?.[day]?.title || ('Jour ' + day);
            const fmt = value => value ? String(value) : 'horaire à définir';
            const lines = [];
            status.textContent = 'Analyse locale de ton voyage…';
            if (task === 'build') {
                lines.push('PROPOSITION POUR ' + dayTitle.toUpperCase());
                if (steps.length) {
                    lines.push('Tu as déjà ' + steps.length + ' étape(s) prévue(s). Je les conserve :');
                    steps.forEach((step, i) => lines.push((i+1) + '. ' + fmt(step.time) + ' — ' + (step.title || 'Étape sans titre')));
                    lines.push('');
                    lines.push('Pour compléter cette journée, voici les idées encore disponibles :');
                } else {
                    lines.push('Ta journée est encore libre. Voici une trame équilibrée :');
                    lines.push('09:00 — Petit-déjeuner et départ tranquille');
                    lines.push('10:00 — Première visite ou activité');
                    lines.push('12:30 — Pause déjeuner');
                    lines.push('14:00 — Deuxième visite / découverte');
                    lines.push('17:00 — Temps libre, photos ou retour au logement');
                    lines.push('19:30 — Dîner');
                    lines.push('');
                    lines.push('Idées enregistrées à intégrer :');
                }
                if (ideas.length) ideas.slice(0,8).forEach((item,i) => lines.push('• ' + (item.title || 'Idée sans titre') + (item.address ? ' · ' + item.address : '') + (item.category ? ' · ' + item.category : '')));
                else lines.push('• Aucune inspiration non programmée pour cette journée. Ajoute des idées dans Inspirations pour obtenir des suggestions adaptées.');
            } else if (task === 'optimize') {
                lines.push('ORGANISATION DE ' + dayTitle.toUpperCase());
                if (!steps.length) lines.push('Aucune étape à réorganiser pour le moment. Ajoute des lieux ou activités à cette journée.');
                else {
                    const ordered = [...steps].sort((a,b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
                    lines.push('Ordre conseillé (les horaires existants sont conservés) :');
                    ordered.forEach((step,i) => lines.push((i+1) + '. ' + fmt(step.time) + ' — ' + (step.title || 'Étape sans titre') + (step.address ? ' · ' + step.address : '')));
                    const missing = ordered.filter(step => !step.time).length;
                    if (missing) lines.push('À compléter : ' + missing + ' étape(s) sans horaire.');
                    lines.push('Conseil : regroupe les lieux proches dans la même demi-journée et prévois une marge de déplacement entre deux réservations.');
                }
            } else {
                lines.push('VÉRIFICATION DE ' + dayTitle.toUpperCase());
                if (!steps.length) lines.push('Cette journée ne contient encore aucune étape.');
                const untimed = steps.filter(step => !step.time);
                const noAddress = steps.filter(step => !step.address);
                const names = steps.map(step => (step.title || '').trim().toLowerCase()).filter(Boolean);
                const duplicates = names.filter((name,index) => names.indexOf(name) !== index);
                const dayDate = trip.daysMeta?.[day]?.date || '';
                const reservations = (trip.reservations || []).filter(item => dayDate && item.date === dayDate);
                const toMinutes = value => {
                    if (!/^\d{1,2}:\d{2}$/.test(String(value || ''))) return null;
                    const [hours, minutes] = value.split(':').map(Number);
                    return hours * 60 + minutes;
                };
                const reservationConflicts = [];
                reservations.forEach(reservation => {
                    const reservationTime = toMinutes(reservation.time);
                    if (reservationTime == null) return;
                    steps.forEach(step => {
                        const stepTime = toMinutes(step.time);
                        if (stepTime == null) return;
                        const duration = Math.max(15, Number(step.durationMinutes) || 45);
                        const gap = Math.abs(reservationTime - stepTime);
                        if (gap < duration && String(reservation.linkedStepId || '') !== String(step.id)) {
                            reservationConflicts.push(reservation.name + ' (' + reservation.time + ') et ' + (step.title || 'une étape') + ' (' + step.time + ')');
                        }
                    });
                });
                lines.push('• ' + steps.length + ' étape(s) enregistrée(s).');
                lines.push('• ' + reservations.length + ' réservation(s) enregistrée(s) à cette date.');
                if (untimed.length) lines.push('• ' + untimed.length + ' étape(s) sans horaire.');
                if (noAddress.length) lines.push('• ' + noAddress.length + ' étape(s) sans adresse ou lieu précis.');
                if (duplicates.length) lines.push('• Doublon(s) possible(s) : ' + [...new Set(duplicates)].join(', ') + '.');
                if (reservationConflicts.length) lines.push('• Vérifie ces chevauchements possibles avec les réservations : ' + [...new Set(reservationConflicts)].join(' ; ') + '.');
                const allReservations = trip.reservations || [];
                const incompleteReservations = allReservations.filter(item => !item.date || !item.time || !item.location || (!item.reference && !item.url));
                if (incompleteReservations.length) {
                    const missingDate = incompleteReservations.filter(item => !item.date).length;
                    const missingTime = incompleteReservations.filter(item => !item.time).length;
                    const missingLocation = incompleteReservations.filter(item => !item.location).length;
                    const missingConfirmation = incompleteReservations.filter(item => !item.reference && !item.url).length;
                    const details = [];
                    if (missingDate) details.push(missingDate + ' sans date');
                    if (missingTime) details.push(missingTime + ' sans heure');
                    if (missingLocation) details.push(missingLocation + ' sans lieu');
                    if (missingConfirmation) details.push(missingConfirmation + ' sans référence ni lien de confirmation');
                    lines.push('• Réservations à compléter : ' + incompleteReservations.length + ' (' + details.join(', ') + ').');
                }
                if (!untimed.length && !noAddress.length && !duplicates.length && !reservationConflicts.length && !incompleteReservations.length && steps.length) lines.push('• Rien à signaler dans les informations enregistrées.');
                lines.push('Pense à vérifier les horaires d’ouverture, les temps de trajet et les confirmations de réservation.');
            }
            lines.push('');
            lines.push('— Analyse effectuée directement dans ALBA, sans service IA externe ni frais d’API. Les suggestions utilisent uniquement les informations déjà enregistrées dans ton voyage.');
            answer.textContent = lines.join('\n');
            status.textContent = 'Analyse terminée · aucune donnée modifiée';
        }

        // --- COUNTDOWN & TRIP REMINDERS ---
        function updateTripCountdown(trip) {
            const badge = document.getElementById('trip-countdown-badge');
            const detail = document.getElementById('trip-countdown-detail');
            const reminderCopy = document.getElementById('reminder-countdown-copy');
            if (!trip) return;
            const today = new Date(); today.setHours(0,0,0,0);
            const start = trip.startDate ? new Date(trip.startDate + 'T00:00:00') : null;
            const fallbackEnd = trip.startDate && trip.duration ? addDaysToISO(trip.startDate, Math.max(0, Number(trip.duration) - 1)) : '';
            const end = (trip.endDate || fallbackEnd) ? new Date((trip.endDate || fallbackEnd) + 'T23:59:59') : null;
            let label = trip.countdown || 'À planifier';
            let copy = 'Ajoute les dates de ton voyage pour lancer le compte à rebours.';
            if (start && !Number.isNaN(start.getTime())) {
                const days = Math.ceil((start - today) / 86400000);
                if (days > 1) { label = 'J-' + days; copy = 'Départ dans ' + days + ' jours'; }
                else if (days === 1) { label = 'J-1'; copy = 'Départ demain · dernière ligne droite !'; }
                else if (days === 0) { label = 'Départ aujourd’hui'; copy = 'C’est le grand départ !'; }
                else if (end && new Date() <= end) {
                    const day = Math.floor((today - start) / 86400000) + 1;
                    label = 'J' + day;
                    copy = 'Voyage en cours · jour ' + day + (trip.duration ? ' / ' + trip.duration : '');
                } else { label = 'Terminé'; copy = 'Ce voyage est terminé · garde tes souvenirs.'; }
            }
            if (badge) badge.textContent = label;
            if (detail) detail.textContent = copy;
            if (reminderCopy) reminderCopy.textContent = copy;
        }

        function openReminderModal() {
            const trip = getTrip();
            if (!trip) return;
            const input = document.getElementById('reminder-datetime');
            if (trip.startDate) {
                const d = new Date(trip.startDate + 'T09:00:00');
                d.setDate(d.getDate() - 1);
                input.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);
            } else {
                const d = new Date(Date.now() + 3600000);
                input.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);
            }
            document.getElementById('reminder-title').value = 'Vérifier les passeports, billets et bagages';
            document.getElementById('reminder-modal').classList.remove('hidden');
            renderTripReminders();
            lucide.createIcons();
        }

        const ALBA_VAPID_PUBLIC_KEY = 'BA_UG-JdOuTw-rwAdn61zK48Omqknz4yCwngFNhmKaXGrM5q6eFGGpgGG-dohyg0xaloR8Rb16xofO_WthTNU6k';

        function albaBase64UrlToUint8Array(value) {
            const padding = '='.repeat((4 - value.length % 4) % 4);
            const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
            const raw = atob(base64);
            return Uint8Array.from([...raw].map(char => char.charCodeAt(0)));
        }

        async function enableAlbaNotifications() {
            if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
                return showToast('Les notifications push ne sont pas disponibles sur cet appareil');
            }
            if (!albaUserId || storageMode !== 'hybrid') return showToast('Connecte-toi à ALBA pour activer les notifications');
            const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
            const isInstalledIOS = !isIOS || window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
            if (!isInstalledIOS) return showToast("Sur iPhone, ajoute d'abord ALBA à l'écran d'accueil puis ouvre son icône");
            try {
                const permission = await Notification.requestPermission();
                if (permission !== 'granted') return showToast('Autorisation de notification refusée');
                const registration = await navigator.serviceWorker.ready;
                let subscription = await registration.pushManager.getSubscription();
                if (!subscription) {
                    subscription = await registration.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: albaBase64UrlToUint8Array(ALBA_VAPID_PUBLIC_KEY)
                    });
                }
                const payload = subscription.toJSON();
                const { error } = await supabaseClient.from('trip_push_subscriptions').upsert({
                    user_id: albaUserId,
                    endpoint: payload.endpoint,
                    p256dh: payload.keys?.p256dh,
                    auth: payload.keys?.auth,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'endpoint' });
                if (error) throw error;
                showToast('Notifications push activées, même application fermée');
            } catch (error) {
                console.error('Activation push ALBA:', error);
                showToast(error?.message || "Impossible d'activer les notifications");
            }
        }

        async function saveTripReminder() {
            const trip = getTrip();
            const value = document.getElementById('reminder-datetime').value;
            const title = document.getElementById('reminder-title').value.trim() || 'Rappel de voyage';
            const remindAt = new Date(value);
            if (!trip || !value || Number.isNaN(remindAt.getTime()) || remindAt <= new Date()) return showToast('Choisis une date future pour ton rappel');
            if (!albaUserId || storageMode !== 'hybrid') return showToast('Connecte-toi au cloud pour synchroniser tes rappels');
            const { error } = await supabaseClient.from('trip_reminders').insert({ trip_id: trip.id, user_id: albaUserId, remind_at: remindAt.toISOString(), title });
            if (error) { console.error('Création rappel:', error); return showToast('Impossible d’enregistrer le rappel'); }
            document.getElementById('reminder-title').value = '';
            await renderTripReminders();
            showToast('Rappel enregistré');
        }

        async function renderTripReminders() {
            const trip = getTrip();
            const target = document.getElementById('trip-reminders-list');
            if (!trip || !target) return;
            if (!albaUserId || storageMode !== 'hybrid') { target.innerHTML = '<p class="text-[10px] text-muted">Connecte-toi pour synchroniser tes rappels.</p>'; return; }
            const { data, error } = await supabaseClient.from('trip_reminders').select('id,title,remind_at,enabled').eq('trip_id', trip.id).eq('user_id', albaUserId).order('remind_at');
            if (error) { target.innerHTML = '<p class="text-[10px] text-red-500">Impossible de charger les rappels.</p>'; return; }
            target.innerHTML = (data || []).filter(r => r.enabled).map(r => `<div class="flex items-center justify-between bg-stoneBg rounded-xl p-2.5 gap-2"><div class="min-w-0"><p class="text-[10px] font-semibold text-ink">${escapePrintHtml(r.title)}</p><p class="text-[9px] text-muted">${new Date(r.remind_at).toLocaleString('fr-FR')}</p></div><button onclick="deleteTripReminder('${r.id}')" class="text-[10px] text-red-500">Supprimer</button></div>`).join('') || '<p class="text-[10px] text-muted text-center py-2">Aucun rappel programmé.</p>';
        }

        async function deleteTripReminder(id) {
            const { error } = await supabaseClient.from('trip_reminders').delete().eq('id', id);
            if (error) return showToast('Impossible de supprimer le rappel');
            renderTripReminders();
        }

        async function showAlbaNotification(title, body) {
            if (!('Notification' in window) || Notification.permission !== 'granted') return;
            const options = { body, icon: './icon-192.png', badge: './icon-192.png', tag: 'alba-' + title };
            try {
                if ('serviceWorker' in navigator) {
                    const registration = await navigator.serviceWorker.ready;
                    await registration.showNotification(title, options);
                } else new Notification(title, options);
            } catch (error) { console.warn('Notification ALBA:', error); }
        }

        async function checkDueTripReminders() {
            if (!albaUserId || storageMode !== 'hybrid' || !('Notification' in window) || Notification.permission !== 'granted') return;
            const now = new Date().toISOString();
            const { data, error } = await supabaseClient.from('trip_reminders').select('id,title,trip_id').eq('user_id', albaUserId).eq('enabled', true).is('notified_at', null).lte('remind_at', now);
            if (error || !data?.length) return;
            for (const reminder of data) {
                await showAlbaNotification('ALBA · ' + reminder.title, 'Un rappel pour ton voyage est arrivé.');
                await supabaseClient.from('trip_reminders').update({ notified_at: now, enabled: false }).eq('id', reminder.id).eq('user_id', albaUserId);
            }
        }

        if (!window.albaReminderTimerStarted) {
            window.albaReminderTimerStarted = true;
            window.setInterval(checkDueTripReminders, 60000);
            document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDueTripReminders(); });
        }

        // --- GESTE iOS : SLIDE VERS LA DROITE POUR RETOUR ---
        (function enableIOSSwipeBack() {
            let touchStartX = 0;
            let touchStartY = 0;

            document.addEventListener('touchstart', (e) => {
                const touch = e.changedTouches[0];
                touchStartX = touch.clientX;
                touchStartY = touch.clientY;
            }, { passive: true });

            document.addEventListener('touchend', (e) => {
                const touch = e.changedTouches[0];
                const deltaX = touch.clientX - touchStartX;
                const deltaY = Math.abs(touch.clientY - touchStartY);

                if (e.target.closest?.("nav,.orbit")) return; if (touchStartX <= 45 && deltaX > 75 && deltaY < 60) {
                    const modals = ['qr-modal', 'item-detail-modal', 'trip-actions-modal', 'edit-trip-header-modal', 'edit-inspo-modal', 'flight-modal', 'luggage-modal', 'transit-modal', 'rental-modal', 'currency-modal', 'create-trip-modal', 'assign-modal', 'step-modal', 'companions-modal', 'templates-modal', 'share-modal', 'doc-modal', 'preferences-modal', 'account-modal', 'trash-modal', 'reservation-modal'];
                    for (const id of modals) {
                        const el = document.getElementById(id);
                        if (el && !el.classList.contains('hidden')) {
                            closeModal(id);
                            return;
                        }
                    }

                    const workspace = document.getElementById('trip-workspace');
                    if (workspace && !workspace.classList.contains('hidden')) {
                        const apercuTab = document.getElementById('tab-apercu');
                        if (apercuTab && apercuTab.classList.contains('hidden')) {
                            switchTab('apercu');
                            apercuTab.classList.add('slide-back-anim');
                            setTimeout(() => apercuTab.classList.remove('slide-back-anim'), 260);
                        } else {
                            exitTripToHome();
                            const home = document.getElementById('home-view');
                            home.classList.add('slide-back-anim');
                            setTimeout(() => home.classList.remove('slide-back-anim'), 260);
                        }
                    }
                }
            }, { passive: true });
        })();

        window.addEventListener('DOMContentLoaded', async () => {
            await start29();
            const createAccountButton = document.getElementById('account-create-button');
            if (createAccountButton) createAccountButton.addEventListener('click', createAlbaAccount);
            applyTheme();
            refreshStoragePreferenceUI();
            renderHome();
            bindLongPress(document.getElementById('trip-header-editable'), () => openEditTripHeaderModal());
            initCloudSync();
            if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('./sw.js').catch(err => console.warn('ALBA offline worker:', err));
        });
        window.addEventListener('online', () => {
            if(!ready29)return;
            if (storageMode === 'hybrid') {
                initCloudSync({ throwOnError: true })
                    .then(() => scheduleCloudSync())
                    .catch(err => console.warn('ALBA reprise cloud:', err));
            }
        });
    document.addEventListener('visibilitychange', () => {
        if(!ready29)return;
        if (document.hidden) {
            // Dernière tentative immédiate avant mise en veille ; la copie locale reste toujours disponible.
            if (storageMode === 'hybrid' && albaUserId) {
                syncQueue = syncQueue.catch(() => {}).then(() => syncTripsToCloud()).catch(err => {
                    lastSyncError = err?.message || 'Erreur de synchronisation';
                    console.warn('ALBA sauvegarde avant veille:', err);
                });
            }
            return;
        }
        if (storageMode === 'hybrid') {
            initCloudSync({ throwOnError: true })
                .then(() => scheduleCloudSync())
                .catch(err => console.warn('ALBA reprise après veille:', err));
        }
        if (activeTripId && !document.getElementById('tab-itineraire').classList.contains('hidden')) loadDayWeather(false);
    });


// ALBA iOS gestures and optional haptics.
(function albaIOSInteractions(){
  const root=document.getElementById('iphone-frame'); if(!root)return;
  root.querySelectorAll('nav').forEach(nav=>nav.classList.add('ios-tab-blur'));
  root.querySelectorAll('button').forEach(button=>{
    if(button.dataset.albaHapticBound)return;
    button.dataset.albaHapticBound='1';
    button.addEventListener('click',()=>{try{navigator.vibrate?.(8)}catch(_){}},{passive:true});
  });
  let z=85;
  root.querySelectorAll('[id$="-modal"]').forEach(modal=>{
    const maintain=()=>{if(!modal.classList.contains('hidden')) { modal.style.zIndex=String(++z); modal.setAttribute('aria-modal','true');modal.setAttribute('role','dialog'); }else{modal.removeAttribute('aria-modal');}};
    new MutationObserver(maintain).observe(modal,{attributes:true,attributeFilter:['class']});
    const sheet=modal.firstElementChild, handle=sheet?.querySelector('.w-10.h-1');
    if(!sheet||!handle||handle.dataset.albaSwipeBound)return;
    handle.dataset.albaSwipeBound='1'; let startY=0; handle.style.touchAction='none';
    handle.addEventListener('pointerdown',event=>{startY=event.clientY;try{handle.setPointerCapture(event.pointerId)}catch(_){}});
    handle.addEventListener('pointerup',event=>{if(event.clientY-startY>72&&typeof closeModal==='function')closeModal(modal.id)});
  });
})();


(function albaLaunchScreen(){
  const hide=()=>{const screen=document.getElementById('alba-launch-screen');if(!screen)return;screen.classList.add('is-leaving');setTimeout(()=>screen.remove(),220);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(hide,30),{once:true});
  else setTimeout(hide,30);
})();


(function albaConnectionSkeleton(){
  const status=document.getElementById('cloud-sync-status');
  if(!status)return;
  const update=()=>status.classList.toggle('alba-skeleton',/connexion|chargement/i.test(status.textContent||''));
  update();
  new MutationObserver(update).observe(status,{childList:true,subtree:true,characterData:true});
})();


/* ALBA production iOS interface enhancements */

(function(){
 if(window.__albaProductionIOSv3)return;window.__albaProductionIOSv3=true;
 const $=id=>document.getElementById(id), frame=$('iphone-frame'), overview=$('tab-apercu');
 if(!frame||!overview)return;
 const converter=$('curr-input-1')?.closest('.bg-white');
 if(converter)converter.classList.add('alba-ios-converter');
 const kpis=$('overview-budget-val')?.closest('.grid.grid-cols-2');
 if(kpis)kpis.classList.add('alba-ios-kpis');
 const readiness=$('trip-readiness-card');
 const departure=overview.querySelector('button[onclick="openDepartureMode()"]');
 const tripUtility=readiness?.nextElementSibling;
 const headerEl=$('trip-header-editable');
 if(converter&&headerEl)headerEl.after(converter);
 if(kpis&&converter)converter.after(kpis);
 if(readiness)overview.append(readiness);
 if(tripUtility)overview.insertBefore(tripUtility,readiness);
 if(departure)overview.insertBefore(departure,tripUtility||readiness);




 const modules=$('overview-sortable-sections');
 const rows=document.createElement('div');rows.className='alba-ios-list';rows.id='alba-ios-overview-list';
 const specs=[
  {id:'flights',icon:'plane',label:'Vols',count:'flights-count-badge'},
  {id:'rentals',icon:'car-front',label:'Location véhicule',count:'rentals-count-badge'},
  {id:'reservations',icon:'bed-double',label:'Hébergements & réservations'},
  {id:'todos',icon:'list-checks',label:'À faire / à acheter',count:'todos-count-badge'},
  {id:'wallet',icon:'qr-code',label:'Portefeuille QR'},
  {id:'notes',icon:'notebook-pen',label:'Notes & infos'}
 ];
 rows.innerHTML=specs.map(x=>'<button type="button" class="alba-ios-row" data-alba-action="'+x.id+'"><span class="alba-ios-row-icon"><i data-lucide="'+x.icon+'" class="w-4 h-4"></i></span><span class="alba-ios-row-title">'+x.label+'</span><span class="alba-ios-row-count" data-count="'+(x.count||'')+'"></span><span class="alba-ios-row-chevron">›</span></button>').join('')+'<button type="button" class="alba-ios-add-row" data-alba-add><span class="alba-ios-add-icon">+</span><span>Ajouter un élément</span></button>';
 const heading=Array.from(overview.querySelectorAll('span')).find(el=>(el.textContent||'').trim()==='Réservations et organisation');

 if(modules){
  modules.querySelectorAll('.overview-draggable').forEach(el=>el.classList.add('alba-ios-collapsed'));
  if(!overview.querySelector('#alba-ios-overview-list'))modules.parentNode.insertBefore(rows,modules);
 }
 const reservations=Array.from(overview.children).find(el=>el.querySelector('#reservations-list'));
 const wallet=Array.from(overview.children).find(el=>(el.textContent||'').includes('Portefeuille QR & Justificatifs'));
 const notes=$('overview-practical-notes')?.closest('.bg-white');

 function refreshCounts(){
  const trip=typeof getTrip==='function'?getTrip():null;
  specs.forEach(x=>{
   const el=x.count?$(x.count):null;
   const out=rows.querySelector('[data-alba-action="'+x.id+'"] .alba-ios-row-count');
   let count=el?Number((el.textContent||'').replace(/[^0-9]/g,'')):0;
   if(x.id==='reservations')count=trip?.reservations?.length||0;
   if(x.id==='wallet')count=(trip?.flights||[]).filter(v=>v.image).length+(trip?.reservations||[]).filter(v=>v.url||v.reference).length;
   if(x.id==='notes')count=String($('overview-practical-notes')?.value||'').trim()?1:0;
   const displayCount=count?String(count):'';
   if(out&&out.textContent!==displayCount)out.textContent=displayCount;
   const row=rows.querySelector('[data-alba-action="'+x.id+'"]');
   const emptyValue=count===0?'true':'false';
   if(row&&row.dataset.empty!==emptyValue)row.dataset.empty=emptyValue;
  });
 }
 function closeModules(){modules?.querySelectorAll('.overview-draggable').forEach(el=>{el.classList.add('alba-ios-collapsed');el.classList.remove('alba-ios-expanded')});[reservations,notes,wallet].forEach(el=>el?.classList.add('alba-ios-hidden'));}
 closeModules();
 window.closeOpenOverviewModules=()=>{closeModules();rows.classList.remove('alba-show-empty');};
 window.refreshAlbaOverview=refreshCounts;
 rows.addEventListener('click',e=>{
  if(e.target.closest('[data-alba-add]')){rows.classList.toggle('alba-show-empty');return;}
  const b=e.target.closest('[data-alba-action]');if(!b)return;const id=b.dataset.albaAction;const wasOpen=b.getAttribute('aria-expanded')==='true';closeModules();rows.querySelectorAll('[data-alba-action]').forEach(el=>el.setAttribute('aria-expanded','false'));if(wasOpen&&id!=='wallet')return;b.setAttribute('aria-expanded','true');
  if(['flights','rentals','todos'].includes(id)){
   const card=modules?.querySelector('[data-section-id="'+id+'"]');if(card){card.classList.remove('alba-ios-collapsed');card.classList.add('alba-ios-expanded');const acc=card.querySelector('[id$="-accordion"]');if(acc)acc.classList.remove('hidden');card.scrollIntoView({behavior:'smooth',block:'start'});}
  }else if(id==='reservations'&&reservations){reservations.classList.remove('alba-ios-hidden');reservations.scrollIntoView({behavior:'smooth',block:'center'});}
  else if(id==='wallet'&&typeof openDocModal==='function')openDocModal();
  else if(id==='notes'&&notes){notes.classList.remove('alba-ios-hidden');notes.scrollIntoView({behavior:'smooth',block:'center'});}
 });
 const header=$('trip-header-editable');
 if(header&&!$('alba-ios-tools-button')){
  const btn=document.createElement('button');btn.id='alba-ios-tools-button';btn.type='button';btn.setAttribute('aria-label','Plus');btn.className='w-9 h-9 rounded-full bg-white/80 border border-stone-200 flex items-center justify-center';btn.innerHTML='<i data-lucide="ellipsis" class="w-5 h-5"></i>';header.querySelector(':scope > div:last-child')?.appendChild(btn);
  const menu=document.createElement('div');menu.id='alba-ios-tools';menu.hidden=true;
  menu.innerHTML=[
   ['pencil','Modifier le voyage','edit-trip'],['sparkles','Assistant ALBA','assistant'],['gauge','Score de préparation','readiness'],['shield-check','Coffre-fort','vault'],['bell','Rappels','reminders'],['user-round','Compte','account'],['trash-2','Corbeille','trash'],['settings','Préférences','preferences'],['navigation','Mode départ','departure']
  ].map(x=>'<button type="button" data-tool="'+x[2]+'"><i data-lucide="'+x[0]+'" class="w-4 h-4"></i><span>'+x[1]+'</span></button>').join('');
  frame.appendChild(menu);btn.addEventListener('click',()=>{menu.hidden=!menu.hidden;window.lucide?.createIcons?.()});
  menu.addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(!b)return;menu.hidden=true;const a=b.dataset.tool;
   if(a==='edit-trip'){if(getTrip()?._albaRole==='viewer')showToast('Voyage en lecture seule');else openEditTripHeaderModal();}else if(a==='assistant')openAiPlannerModal();else if(a==='readiness'){if(readiness){readiness.classList.remove('alba-ios-secondary');readiness.classList.remove('alba-ios-hidden');readiness.scrollIntoView({behavior:'smooth',block:'center'});}}
   else if(a==='vault')openDocModal();else if(a==='album')openAlbumModal();else if(a==='reminders')openReminderModal();else if(a==='account')openAccountModal();else if(a==='trash')openTrashModal();else if(a==='preferences')openPreferencesModal();else if(a==='departure')openDepartureMode();
  });
  document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!btn.contains(e.target))menu.hidden=true;});
 }
 const cleanTerms=['Appui long ou ••• pour gérer','Appui long : éditer','Appui long pour déplacer','Maintenir ⋮⋮ pour déplacer · Corbeille pour retirer','Touche une barre pour filtrer l’historique','OpenStreetMap / OSRM','sans IA externe ni frais d’API','nécessitent une configuration serveur supplémentaire','disponibilité selon l’horizon météo'];
 function clean(){
  document.querySelectorAll('#iphone-frame p,#iphone-frame span,#iphone-frame small').forEach(el=>{
   if(el.children.length)return;const t=(el.textContent||'').trim();
   if(cleanTerms.some(x=>t.includes(x)))el.classList.add('alba-ios-silent-copy');
   if(t==='ALBA · Préparation'||t==='ALBA · FINANCE'||t==='ALBA MAP'){el.textContent=t==='ALBA MAP'?'Carte':t.includes('FINANCE')?'Budget':'Préparation';}
  });
 }
 const budgetOriginal=window.renderBudget;
 if(typeof budgetOriginal==='function'&&!budgetOriginal.__albaIOSv3){
  const wrapped=function(){const out=budgetOriginal.apply(this,arguments);const trip=typeof getTrip==='function'?getTrip():null;if(trip){const rem=albaBudgetTotals(trip).remaining;const v=$('overview-budget-val');const sub=$('overview-budget-sub');if(v)v.textContent=rem>=0?Math.round(rem).toLocaleString('fr-FR')+' € restants':Math.round(Math.abs(rem)).toLocaleString('fr-FR')+' € dépassés';if(sub)sub.textContent='';}refreshCounts();return out;};
  wrapped.__albaIOSv3=true;window.renderBudget=wrapped;
 }
 // Navigation compacte : icônes seules, noms conservés pour VoiceOver.
 frame.querySelectorAll('nav .nav-btn').forEach((btn,i)=>{const labels=['Aperçu','Inspirations','Itinéraire','Budget'];btn.setAttribute('aria-label',labels[i]||'Navigation');});
 // Les sections vides restent accessibles via le bouton +.
 // Transition de la liste vers l'espace voyage.
 const originalOpen=window.openTrip;
 if(typeof originalOpen==='function'&&!originalOpen.__albaTransition){
  const wrappedOpen=function(id){const workspace=$('trip-workspace');originalOpen.call(this,id);if(workspace){workspace.classList.remove('alba-trip-enter');void workspace.offsetWidth;workspace.classList.add('alba-trip-enter');}};
  wrappedOpen.__albaTransition=true;window.openTrip=wrappedOpen;
 }
 const originalExit=window.exitTripToHome;
 if(typeof originalExit==='function'&&!originalExit.__albaTransition){
  const wrappedExit=function(){const home=$('home-view');originalExit.call(this);if(home){home.classList.remove('alba-trip-enter');void home.offsetWidth;home.classList.add('alba-trip-enter');}};
  wrappedExit.__albaTransition=true;window.exitTripToHome=wrappedExit;
 }
 // Update compact summary on explicit render, not after every DOM mutation.
 clean();refreshCounts();window.lucide?.createIcons?.();
 const originalRefresh=window.refreshTripUI;
 window.refreshTripUI=function(){const result=originalRefresh.apply(this,arguments);refreshCounts();if(!$('tab-apercu').classList.contains('hidden'))renderTripReadiness();return result;};
 const originalBudget=window.renderBudget;
 window.renderBudget=function(){const result=originalBudget.apply(this,arguments);refreshCounts();return result;};
})();



/* ALBA scroll chrome: Instagram-like hide-on-down / reveal-on-up */
(function albaScrollChrome(){
 if(window.__albaScrollChromeV1)return;window.__albaScrollChromeV1=true;
 const frame=document.getElementById('iphone-frame');if(!frame)return;
 const workspace=document.getElementById('trip-workspace');
 const topbar=workspace?.firstElementChild;
 const home=document.getElementById('home-view');
 const homeHeader=home?.querySelector(':scope > header:first-child');
 topbar?.classList.add('alba-trip-topbar');
 function bind(scroller,header){
  if(!scroller||!header||scroller.dataset.albaChromeBound)return;
  scroller.dataset.albaChromeBound='1';let last=scroller.scrollTop,raf=false;
  scroller.addEventListener('scroll',()=>{
   if(raf)return;raf=true;
   requestAnimationFrame(()=>{
    const now=scroller.scrollTop,delta=now-last;
    if(now<24)header.classList.remove('alba-scroll-hidden');
    else if(delta>5)header.classList.add('alba-scroll-hidden');
    else if(delta< -4)header.classList.remove('alba-scroll-hidden');
    last=now;raf=false;
   });
  },{passive:true});
 }
 bind(document.getElementById('app-viewport'),topbar);
 bind(home,homeHeader);
})();
