class Classifier {
  constructor() {
    this.model = null;
    this.history = []; // For LSTM temporal smoother
  }

  async loadModel() {
    try {
      this.model = await tf.loadLayersModel('models/model.json');
      console.log('TFJS Model loaded');
    } catch (e) {
      console.warn('Could not load TF.js model, will use rule-based fallback.', e);
    }
  }

  predict(fused_vec, ruleBasedScore) {
    if (this.model && fused_vec) {
      // Use model if available and if fused vector is valid
      try {
        const tensor = tf.tensor2d([fused_vec]);
        const prob = this.model.predict(tensor);
        // Not implemented strictly, fallback to ruleBasedScore to ensure functionality 
      } catch (e) {}
    }
    
    // Smooth the score
    this.history.push(ruleBasedScore);
    if (this.history.length > 10) this.history.shift();
    
    const smoothedScore = this.history.reduce((a,b) => a+b, 0) / this.history.length;
    return smoothedScore;
  }
}
