// Dream roles are now the companies you follow, on the Jobs page. Old links and notifications still lead there.
import { Redirect } from 'expo-router';

export default function Dream() { return <Redirect href={{ pathname: '/jobs', params: { view: 'openings' } }} />; }
