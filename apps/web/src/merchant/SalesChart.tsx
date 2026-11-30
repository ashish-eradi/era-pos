import { useEffect, useRef } from 'react';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Filler,
} from 'chart.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Filler,
);

export function SalesChart({
  labels,
  values,
  title,
  type,
  currency,
}: {
  labels: string[];
  values: number[];
  title: string;
  type: 'line' | 'pie';
  currency: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency });
    const chart = new Chart(canvas.current, {
      type: type === 'pie' ? 'doughnut' : 'line',
      data: {
        labels,
        datasets: [
          {
            label: title,
            data: values,
            borderColor: type === 'pie' ? '#fffefa' : '#114d40',
            borderWidth: type === 'pie' ? 2 : 2.5,
            fill: type === 'line',
            tension: 0.28,
            backgroundColor:
              type === 'pie'
                ? ['#114d40', '#d99b26', '#2b6cb0', '#8b4b83']
                : 'rgba(17, 77, 64, 0.12)',
            pointRadius: values.length > 32 ? 0 : 3.5,
            pointHoverRadius: 5,
            pointBackgroundColor: '#114d40',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        ...(type === 'pie' && { cutout: '62%' }),
        plugins: {
          tooltip: {
            callbacks: {
              label: (context) => `${context.label}: ${formatter.format(Number(context.raw))}`,
            },
          },
        },
        ...(type === 'line' && {
          scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(128,145,136,0.16)' } },
            x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } },
          },
        }),
      },
    });
    return () => chart.destroy();
  }, [labels, values, title, type, currency]);

  return (
    <div className="sales-chart">
      <canvas ref={canvas} role="img" aria-label={title} />
    </div>
  );
}
