import { currencyFormatter } from '@era/ui';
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

export const tenderColors = ['#426ac7', '#c07b19', '#287770', '#8b4b83'];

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
    const formatter = currencyFormatter(currency);
    const chart = new Chart(canvas.current, {
      type: type === 'pie' ? 'doughnut' : 'line',
      data: {
        labels,
        datasets: [
          {
            label: title,
            data: values,
            borderColor: type === 'pie' ? '#ffffff' : '#426ac7',
            borderWidth: type === 'pie' ? 2 : 2.5,
            fill: type === 'line',
            tension: 0.28,
            backgroundColor:
              type === 'pie'
                ? tenderColors
                : 'rgba(35, 78, 181, 0.12)',
            pointRadius: values.length > 32 ? 0 : 3.5,
            pointHoverRadius: 5,
            pointBackgroundColor: '#426ac7',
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
    function updateTheme() {
      const styles = getComputedStyle(document.documentElement);
      const muted = styles.getPropertyValue('--muted').trim();
      if (type === 'line') {
        for (const scale of Object.values(chart.options.scales ?? {})) {
          if (scale?.ticks) scale.ticks.color = muted;
          if (scale?.grid) scale.grid.color = styles.getPropertyValue('--line').trim();
        }
      }
      chart.update('none');
    }
    updateTheme();
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    return () => { observer.disconnect(); chart.destroy(); };
  }, [labels, values, title, type, currency]);

  return (
    <div className="sales-chart">
      <canvas ref={canvas} role="img" aria-label={title} />
    </div>
  );
}
