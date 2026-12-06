import { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';
import { formatTimeOfDay } from '../../lib/timeFormat';

export function LiveClock() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = formatTimeOfDay(time, { hour: '2-digit', minute: '2-digit' });
  const dateStr = time.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <div className="dash-clock">
      <div className="dash-clock__icon"><Clock size={20} /></div>
      <div className="dash-clock__info">
        <div className="dash-clock__time">{timeStr}</div>
        <div className="dash-clock__date">{dateStr}</div>
      </div>
    </div>
  );
}
