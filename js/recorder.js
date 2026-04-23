class FlightRecorder {
    constructor() {
        this.logs = [];
        // [FIX 3]: Auto-recovery from local storage if browser crashed
        const recovered = localStorage.getItem('aipf_logs');
        if (recovered) {
            try {
                this.logs = JSON.parse(recovered);
                console.log(`Recovered ${this.logs.length} rows of flight data.`);
            } catch(e) {
                console.error("Failed to parse recovered logs");
            }
        }
    }
    log(data) {
        this.logs.push({...data, timestamp: Date.now()});
        
        // Auto-save every ~30 frames (1 second) to prevent data loss
        if (this.logs.length % 30 === 0) {
            localStorage.setItem('aipf_logs', JSON.stringify(this.logs));
        }
    }
    export() {
        if (this.logs.length === 0) {
            alert('No data to export.');
            return;
        }
        
        // Manual CSV generation (Removed PapaParse dependency)
        const keys = Object.keys(this.logs[0]);
        const header = keys.join(',');
        const rows = this.logs.map(log => {
            return keys.map(k => log[k]).join(',');
        });
        const csv = [header, ...rows].join('\n');
        
        const blob = new Blob([csv], { type:'text/csv' });
        const a    = document.createElement('a');
        a.href     = URL.createObjectURL(blob);
        a.download = `aipf_flight_log_${Date.now()}.csv`;
        a.click();
        
        // Clear autosave after successful export
        localStorage.removeItem('aipf_logs');
        this.logs = [];
    }
}
