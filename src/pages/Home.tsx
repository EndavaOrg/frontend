import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import SearchForm from '../components/SearchForm';
import MotorcycleSearchForm from '../components/MotorcycleSearchForm';
import TruckSearchForm from '../components/TruckSearchForm';
import axios from 'axios';
import { fetchRecommendations } from '../utils/recommendations';
import { SERVER_ERROR_MESSAGE } from '../hooks/useResultCount';
import type { User } from 'firebase/auth';

type HomeProps = {
  user: User | null;
};

type Preference = {
  make?: string;
  model?: string;
  first_registration?: number;
  mileage_km?: number;
  price_eur?: number;
  fuel_type?: string;
  gearbox?: string;
  _vehicleType: 'car' | 'motorcycle' | 'truck';
};

// Zunaj komponente: sicer je ob vsakem izrisu nov seznam in učinek tipkanja se po nepotrebnem znova zažene.
const EXAMPLE_PROMPTS = [
  "Želim si električni avto, novejši od leta 2018",
  "Želim si res star avto",
  "Želim si motor za manj kot 3000 €",
];

type VehicleKindName = 'car' | 'motorcycle' | 'truck';

export default function Home({ user }: HomeProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'car' | 'motorcycle' | 'truck'>('car');
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const API_BASE_URL = import.meta.env.VITE_BACKEND_API_URL;

  const [recommendedCars, setRecommendedCars] = useState<any[]>([]);
  const [currentSlide, setCurrentSlide] = useState(0);

  const [currentExampleIndex, setCurrentExampleIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);

  const handleSearch = (params: any, type: VehicleKindName = 'car') => {
    localStorage.setItem('searchParams', JSON.stringify(params));
    localStorage.setItem('searchType', type);
    navigate('/results');
  };

  const handleAiSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;

    try {
      setAiLoading(true);
      const response = await axios.post(`${API_BASE_URL}/api/ai/search`, {
        prompt: aiQuery.trim(),
      });

      // Backend vrne { vehicleType, results }; vehicleType pove, ali so to avtomobili, motorji ali tovornjaki.
      const data = response.data;
      const results = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
      const vehicleType: VehicleKindName = ['car', 'motorcycle', 'truck'].includes(data?.vehicleType) ? data.vehicleType : 'car';

      if (results.length > 0) {
        // Rezultati gredo na stran z rezultati prek stanja navigacije (ne prek localStorage, ki ima omejitev ~5 MB).
        navigate('/results', { state: { aiResults: results, vehicleType } });
      } else {
        alert("Ni rezultatov.");
      }
    } catch (error) {
      console.error('AI search failed:', error);
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 504) alert("AI iskanje je trajalo predolgo. Poskusite znova.");
      else if (status === undefined) alert(`Napaka pri AI iskanju. ${SERVER_ERROR_MESSAGE}`);
      else alert("Napaka pri AI iskanju. Poskusite znova pozneje.");
    } finally {
      setAiLoading(false);
    }
  };

  const fetchRecommendedCars = async (preferences?: Preference[]) => {
    setRecommendedCars(await fetchRecommendations(API_BASE_URL, preferences));
  };

  const fetchUserPreferences = async () => {
    // Priporočila so prikazana samo prijavljenim, zato jih za neprijavljene ni treba nalagati.
    if (!user) {
      setRecommendedCars([]);
      return;
    }

    try {
      const token = await user.getIdToken();

      const [carRes, motoRes, truckRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/users/${user.uid}/preferences/car`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios.get(`${API_BASE_URL}/api/users/${user.uid}/preferences/motorcycle`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios.get(`${API_BASE_URL}/api/users/${user.uid}/preferences/truck`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const carPrefs = Array.isArray(carRes.data.preferences) ? carRes.data.preferences as Preference[] : [];
      const motoPrefs = Array.isArray(motoRes.data.preferences) ? motoRes.data.preferences as Preference[] : [];
      const truckPrefs = Array.isArray(truckRes.data.preferences) ? truckRes.data.preferences as Preference[] : [];


      const allPrefs: Preference[] = [
  ...carPrefs.map((pref) => ({ ...pref, _vehicleType: 'car' as const })),
  ...motoPrefs.map((pref) => ({ ...pref, _vehicleType: 'motorcycle' as const })),
  ...truckPrefs.map((pref) => ({ ...pref, _vehicleType: 'truck' as const })),
];


      fetchRecommendedCars(allPrefs);
    } catch (err) {
      console.error('Failed to fetch user preferences:', err);
      fetchRecommendedCars();
    }
  };

  useEffect(() => {
    fetchUserPreferences();
  }, [user]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % Math.max(1, Math.ceil(recommendedCars.length / 4)));
    }, 4000);

    return () => clearInterval(interval);
  }, [recommendedCars]);

  // Učinek tipkanja v iskalni vrstici: en znak na 50 ms, nato 2 s premora in naslednji primer.
  // (Prej je bil setTimeout klican znotraj setState, kar React v StrictMode izvede dvakrat in primer preskoči.)
  useEffect(() => {
    const currentPrompt = EXAMPLE_PROMPTS[currentExampleIndex];
    const done = charIndex >= currentPrompt.length;

    const timer = setTimeout(() => {
      if (done) {
        setCurrentExampleIndex((prevIndex) => (prevIndex + 1) % EXAMPLE_PROMPTS.length);
        setCharIndex(0);
      } else {
        setCharIndex((prev) => prev + 1);
      }
    }, done ? 2000 : 50);

    return () => clearTimeout(timer);
  }, [currentExampleIndex, charIndex]);

  return (
    <div className="container-fluid px-0">
      <section className="hero-section text-white text-center d-flex align-items-center justify-content-center">
        <div className="overlay"></div>
        <div className="content">
          <h1 className="display-4 fw-bold">Najdite vozilo svojih sanj</h1>
          <p className="lead">Primerjaj cene avtomobilov, motorjev in tovornjakov z enega mesta.</p>

          <form onSubmit={handleAiSearch} className="ai-search-bar mt-4">
            <div className="ai-search-inner d-flex align-items-center">
              <input
                type="text"
                className="form-control flex-grow-1 shadow-none border-0 px-4 py-3"
                placeholder={EXAMPLE_PROMPTS[currentExampleIndex].substring(0, charIndex)}
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
              />
              <button className="btn btn-dark ms-3 px-5 py-3 fw-bold" disabled={aiLoading}>
                {aiLoading ? 'Iskanje...' : 'Išči'}
              </button>
            </div>
          </form>
        </div>
      </section>

      <div className="container py-5">
        <div className="row">
          <div className="col-lg-3 mb-4">
            <aside className="card shadow-sm p-4">
              <h5 className="fw-bold mb-4 text-dark">Kaj pridobiš z uporabo?</h5>
              <ul className="list-unstyled small text-muted">
                <li>✔️ Preveri najnovejše modele in cene</li>
                <li>✔️ Dostop do preverjenih prodajalcev</li>
                <li>✔️ Podrobne specifikacije in oprema</li>
                <li>✔️ Lokacije in kontakti prodajnih mest</li>
                <li>✔️ Sledenje cenam in priljubljenosti</li>
              </ul>
            </aside>
          </div>

          <div className="col-lg-9">
            <div className="card p-4 shadow-sm bg-white rounded-4">
              <div className="d-flex justify-content-center gap-3 mb-4">
                <button
                  className={`btn btn-outline-dark px-4 py-2 fw-bold ${activeTab === 'car' ? 'active' : ''}`}
                  onClick={() => setActiveTab('car')}
                >
                  🚗 Avtomobili
                </button>
                <button
                  className={`btn btn-outline-dark px-4 py-2 fw-bold ${activeTab === 'motorcycle' ? 'active' : ''}`}
                  onClick={() => setActiveTab('motorcycle')}
                >
                  🏍 Motorji
                </button>
                <button
                  className={`btn btn-outline-dark px-4 py-2 fw-bold ${activeTab === 'truck' ? 'active' : ''}`}
                  onClick={() => setActiveTab('truck')}
                >
                  🚚 Tovornjaki
                </button>
              </div>

              {activeTab === 'car' && <SearchForm onSearch={(params) => handleSearch(params, 'car')} />}
              {activeTab === 'motorcycle' && <MotorcycleSearchForm onSearch={(params) => handleSearch(params, 'motorcycle')} />}
              {activeTab === 'truck' && <TruckSearchForm onSearch={(params) => handleSearch(params, 'truck')} />}
            </div>
          </div>
        </div>
      </div>

      {user && recommendedCars.length > 0 && (
        <section className="container mt-5 mb-5">
          <h4 className="fw-bold mb-4 text-dark text-left">Zanimivo zate</h4>
          <div className="row g-3">
            {recommendedCars
              .slice(currentSlide * 4, currentSlide * 4 + 4)
              .map((car) => (
                <div key={car._id} className="col-md-6 col-lg-3 animate-fade">
                  <div className="card h-100 shadow-sm">
                    <img
                      src={car.image_url || 'https://placehold.co/400x200?text=No+Image'}
                      className="card-img-top"
                      alt={`${car.make} ${car.model}`}
                      style={{ height: '160px', objectFit: 'cover' }}
                    />
                    <div className="card-body d-flex flex-column">
                      <h6 className="fw-bold text-dark">{car.make} {car.model}</h6>
                      <p className="text-muted small mb-2">
                        Letnik: {car.first_registration ?? '—'}<br />
                        Kilometri: {car.mileage_km ? `${car.mileage_km.toLocaleString()} km` : '—'}
                      </p>
                      <div className="mt-auto fw-bold text-primary">
                        {car.price_eur ? `${car.price_eur.toLocaleString()} €` : '—'}
                      </div>
                      <a
                        href={car.link}
                        className="btn btn-sm btn-outline-primary mt-2"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Ogled ponudbe
                      </a>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
