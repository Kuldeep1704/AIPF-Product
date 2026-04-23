class FlightRecorder {
    constructor() {
        this.logs = [];
    }
    log(data) {
        this.logs.push({...data, timestamp: Date.now()});
    }
    export() {
        if (!window.Papa) {
            console.error("PapaParse not loaded");
            return;
        }
        const csv = Papa.unparse(this.logs);
        const blob = new Blob([csv], { type:'text/csv' });
        const a    = document.createElement('a');
        a.href     = URL.createObjectURL(blob);
        a.download = `aipf_flight_log_${Date.now()}.csv`;
        a.click();
    }
}
