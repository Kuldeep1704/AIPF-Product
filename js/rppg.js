class RPPGExtractor {
    constructor() {
        this.buffer = [];
        this.times = [];
        this.maxLen = 300; // 10 seconds of history at 30 fps
        this.canvasCtx = null;
        
        this.currentHR = 75;
        this.currentRMSSD = 40;
        this.lastPitch = undefined;
    }
    
    extractHeartRate(videoElement, landmarks, timestamp, headPitch) {
        if (!landmarks || landmarks.length === 0) return { hr: this.currentHR, rmssd: this.currentRMSSD };
        
        // [FIX 2]: MOTION NOISE REJECTION
        if (this.lastPitch !== undefined && headPitch !== undefined) {
            const pitchVelocity = Math.abs(headPitch - this.lastPitch);
            this.lastPitch = headPitch;
            
            // If the pilot's head moves too fast (>3 degrees between frames), reject the frame!
            if (pitchVelocity > 3.0) {
                return { hr: this.currentHR, rmssd: this.currentRMSSD };
            }
        } else {
            this.lastPitch = headPitch;
        }
        
        const face = landmarks[0];
        
        // Forehead approximation
        const top = face[10].y;
        const bottom = face[9].y;
        const left = face[67].x;
        const right = face[297].x;
        
        const vidW = videoElement.videoWidth;
        const vidH = videoElement.videoHeight;
        
        if (!vidW || !vidH) return { hr: this.currentHR, rmssd: this.currentRMSSD };
        
        const x = Math.floor(left * vidW);
        const y = Math.floor(top * vidH);
        const w = Math.floor((right - left) * vidW);
        const h = Math.floor((bottom - top) * vidH);
        
        if (w <= 0 || h <= 0 || x < 0 || y < 0 || x+w > vidW || y+h > vidH) {
            return { hr: this.currentHR, rmssd: this.currentRMSSD };
        }
        
        if (!this.canvasCtx) {
            const canvas = document.createElement('canvas');
            this.canvasCtx = canvas.getContext('2d', { willReadFrequently: true });
        }
        
        this.canvasCtx.canvas.width = w;
        this.canvasCtx.canvas.height = h;
        this.canvasCtx.drawImage(videoElement, x, y, w, h, 0, 0, w, h);
        
        const frame = this.canvasCtx.getImageData(0, 0, w, h);
        const data = frame.data;
        
        let sumG = 0;
        for (let i = 0; i < data.length; i += 4) {
            sumG += data[i + 1]; 
        }
        const avgG = sumG / (data.length / 4);
        
        this.buffer.push(avgG);
        this.times.push(timestamp);
        
        if (this.buffer.length > this.maxLen) {
            this.buffer.shift();
            this.times.shift();
        }
        
        return this.computeHR();
    }
    
    computeHR() {
        if (this.buffer.length < 90) { 
            return { hr: this.currentHR, rmssd: this.currentRMSSD };
        }
        
        const windowSize = 30;
        const detrended = [];
        for (let i = 0; i < this.buffer.length; i++) {
            let start = Math.max(0, i - Math.floor(windowSize/2));
            let end = Math.min(this.buffer.length, i + Math.floor(windowSize/2));
            let sum = 0;
            for(let j=start; j<end; j++) sum += this.buffer[j];
            let avg = sum / (end - start);
            detrended.push(this.buffer[i] - avg);
        }
        
        const peaks = [];
        for (let i = 1; i < detrended.length - 1; i++) {
            if (detrended[i] > detrended[i-1] && detrended[i] > detrended[i+1] && detrended[i] > 1.0) {
                if (peaks.length === 0 || (this.times[i] - peaks[peaks.length-1].time) > 330) {
                    peaks.push({val: detrended[i], time: this.times[i]});
                }
            }
        }
        
        if (peaks.length < 2) return { hr: this.currentHR, rmssd: this.currentRMSSD };
        
        const ibis = [];
        for (let i = 1; i < peaks.length; i++) {
            ibis.push(peaks[i].time - peaks[i-1].time);
        }
        
        const avgIbi = ibis.reduce((a,b)=>a+b,0) / ibis.length;
        let rawHR = 60000 / avgIbi;
        
        let sumSq = 0;
        for (let i = 1; i < ibis.length; i++) {
            sumSq += Math.pow(ibis[i] - ibis[i-1], 2);
        }
        let rawRMSSD = ibis.length > 1 ? Math.sqrt(sumSq / (ibis.length - 1)) : 0;
        
        if (rawHR > 40 && rawHR < 180) {
            this.currentHR = (0.9 * this.currentHR) + (0.1 * rawHR); 
        }
        
        if (rawRMSSD > 5 && rawRMSSD < 150) {
            this.currentRMSSD = (0.9 * this.currentRMSSD) + (0.1 * rawRMSSD);
        }
        
        return { hr: this.currentHR, rmssd: this.currentRMSSD };
    }
}
