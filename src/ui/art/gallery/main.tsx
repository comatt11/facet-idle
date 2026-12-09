import { render } from 'preact';
import { Gallery } from './Gallery';
import '../../styles/app.css';
import '../art.css';
import './gallery.css';

render(<Gallery />, document.getElementById('app')!);
