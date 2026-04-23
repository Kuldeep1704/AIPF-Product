class Dashboard {
  constructor() {
    this.scoreChart = null;
    this.hrvChart = null;
    this.edaChart = null;
    
    this.timeLabels = [];
    this.scoreData = [];
    this.hrData = [];
    this.rmssdData = [];
    this.edaData = [];
  }

  initCharts() {
    const ctxScore = document.getElementById('scoreChart').getContext('2d');
    const ctxHrv = document.getElementById('hrvChart').getContext('2d');
    const ctxEda = document.getElementById('edaChart').getContext('2d');

    Chart.defaults.color = '#a0aec0';
    Chart.defaults.font.family = "'Space Mono', monospace";

    this.scoreChart = new Chart(ctxScore, {
      type: 'line',
      data: {
        labels: this.timeLabels,
        datasets: [{
          label: 'Fatigue Score',
          data: this.scoreData,
          borderColor: '#00d4aa',
          borderWidth: 2,
          fill: true,
          backgroundColor: 'rgba(0, 212, 170, 0.1)',
          tension: 0.4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { min: 0, max: 1 },
          x: { display: false }
        },
        plugins: {
          annotation: {
            annotations: {
              line1: { type: 'line', yMin: 0.38, yMax: 0.38, borderColor: '#f5a623', borderWidth: 1, borderDash: [5,5] },
              line2: { type: 'line', yMin: 0.65, yMax: 0.65, borderColor: '#e84040', borderWidth: 1, borderDash: [5,5] }
            }
          }
        }
      }
    });

    this.hrvChart = new Chart(ctxHrv, {
      type: 'line',
      data: {
        labels: this.timeLabels,
        datasets: [
          { label: 'HR', data: this.hrData, borderColor: '#f5a623', yAxisID: 'y' },
          { label: 'RMSSD', data: this.rmssdData, borderColor: '#4299e1', yAxisID: 'y1' }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { display: false },
          y: { type: 'linear', display: true, position: 'left' },
          y1: { type: 'linear', display: true, position: 'right', grid: { drawOnChartArea: false } }
        }
      }
    });

    this.edaChart = new Chart(ctxEda, {
      type: 'line',
      data: {
        labels: this.timeLabels,
        datasets: [{ label: 'EDA', data: this.edaData, borderColor: '#9f7aea' }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { x: { display: false } }
      }
    });
  }

  updateCharts(score, physio) {
    const now = new Date().toLocaleTimeString();
    
    this.timeLabels.push(now);
    this.scoreData.push(score);
    if(physio) {
        this.hrData.push(physio.hr || 0);
        this.rmssdData.push(physio.rmssd || 0);
        this.edaData.push(physio.eda || 0);
    } else {
        this.hrData.push(0);
        this.rmssdData.push(0);
        this.edaData.push(0);
    }
    
    if (this.timeLabels.length > 30) {
      this.timeLabels.shift();
      this.scoreData.shift();
      this.hrData.shift();
      this.rmssdData.shift();
      this.edaData.shift();
    }

    if(score >= 0.65) {
        this.scoreChart.data.datasets[0].borderColor = '#e84040';
        this.scoreChart.data.datasets[0].backgroundColor = 'rgba(232, 64, 64, 0.1)';
    } else if (score >= 0.38) {
        this.scoreChart.data.datasets[0].borderColor = '#f5a623';
        this.scoreChart.data.datasets[0].backgroundColor = 'rgba(245, 166, 35, 0.1)';
    } else {
        this.scoreChart.data.datasets[0].borderColor = '#00d4aa';
        this.scoreChart.data.datasets[0].backgroundColor = 'rgba(0, 212, 170, 0.1)';
    }

    this.scoreChart.update('none');
    this.hrvChart.update('none');
    this.edaChart.update('none');
  }
}
