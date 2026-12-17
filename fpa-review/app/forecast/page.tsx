import { ForecastView } from '@/components/forecast-view';

// Data comes from the API routes in the browser (the build does not connect to Snowflake).
export const dynamic = 'force-dynamic';

export default function Page() {
  return <ForecastView />;
}
