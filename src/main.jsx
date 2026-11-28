import '@fontsource-variable/public-sans';
// Leaflet y Geoman primero: los tokens propios de styles.css deben poder sobrescribirlos.
import 'leaflet/dist/leaflet.css';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);
