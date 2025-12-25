import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heart, Activity, Thermometer, Droplets, AlertTriangle, CheckCircle, Brain } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface VitalsData {
  timestamp: string;
  bpm: number;
  spo2: number;
  temperature: number;
  ecg?: number; 
}

interface AnomalyStatus {
  is_anomaly: boolean;
  reconstruction_error: number;
  threshold: number;
  rule_based_anomalies: Record<string, string>;
  timestamp: string;
}

// Interface for AI Analysis
interface AiAnalysis {
    summary: string;
    riskLevel: "Low" | "Moderate" | "High";
}

export function LiveMonitoring() {
  const [vitalsData, setVitalsData] = useState<VitalsData[]>([]);
  const [latestVitals, setLatestVitals] = useState<VitalsData | null>(null);
  const [anomalyStatus, setAnomalyStatus] = useState<AnomalyStatus | null>(null);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState("");
  const [availablePatients, setAvailablePatients] = useState<Array<{id: string, name: string}>>([]);
  
  // New state for AI Analysis
  const [aiAnalysisResult, setAiAnalysisResult] = useState<AiAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // 💥 NEW: Data Sending Simulation Function 💥
  const simulateAndSendVitals = async (patientId: string) => {
    if (!patientId) return;

    // Simulate realistic vital sign data (this is the "IoT device" data)
    const mockData = {
        patient_id: patientId,
        bpm: Math.floor(Math.random() * (100 - 60 + 1)) + 60, // 60-100 BPM
        spo2: Math.floor(Math.random() * (100 - 95 + 1)) + 95, // 95-100% SpO2
        temperature: parseFloat((Math.random() * (37.5 - 36.5) + 36.5).toFixed(1)), // 36.5-37.5 °C
        ecg: parseFloat((Math.random() * (1 - 0.5) + 0.5).toFixed(2)), // Mock ECG value
        // Add random extreme values occasionally to test anomaly detection
        ...(Math.random() < 0.05 && { bpm: Math.floor(Math.random() * 40) + 130 }),
    };

    try {
        const response = await fetch("/data", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(mockData),
        });

        if (!response.ok) {
            console.error("Failed to send vital data to backend for storage.");
        }
    } catch (error) {
        console.error("Network error while sending vital data:", error);
    }
  };

  // Fetch vitals data (fetches data ALREADY stored in Firestore)
  const fetchVitals = async () => {
    try {
      const response = await fetch(`/api/patients/${selectedPatient}/vitals`);
      if (response.ok) {
        const data = await response.json();
        setVitalsData(data.history || []);
        setLatestVitals(data.latest);
      } else {
        // No data available
        setVitalsData([]);
        setLatestVitals(null);
      }
    } catch (error) {
      console.error("Error fetching vitals:", error);
      setVitalsData([]);
      setLatestVitals(null);
    }
  };

  // Check for anomalies
  const checkAnomalies = async () => {
    if (!latestVitals) return;

    try {
      const response = await fetch("/api/predict", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(latestVitals),
      });

      if (response.ok) {
        const data = await response.json();
        setAnomalyStatus(data);
      }
    } catch (error) {
      console.error("Error checking anomalies:", error);
    }
  };

  // UPDATED: AI Analysis Function calls dedicated historical endpoint
  const handleAnalyze = async () => {
    if (!selectedPatient) {
        setAiAnalysisResult({
            summary: "Please select a patient to initiate a comprehensive AI analysis.",
            riskLevel: "Low"
        });
        return;
    }
    
    setIsAnalyzing(true);
    setAiAnalysisResult(null);

    try {
        // Call the new backend endpoint for historical analysis
        const response = await fetch(`/api/patients/${selectedPatient}/analyze_health`);
        
        // Simulate network delay for analysis
        await new Promise(resolve => setTimeout(resolve, 1500)); 

        if (response.ok) {
            const data: AiAnalysis = await response.json();
            setAiAnalysisResult(data);
        } else {
            const error = await response.json();
            setAiAnalysisResult({
                summary: `Analysis failed: ${error.summary || 'Backend error occurred.'}`,
                riskLevel: "Low"
            });
        }
    } catch (error) {
        console.error("Historical AI Analysis failed:", error);
        setAiAnalysisResult({
            summary: "Analysis failed due to a network error. Check API connection to the server.",
            riskLevel: "Low"
        });
    } finally {
        setIsAnalyzing(false);
    }
  };
  
  // --- NEW: API call to explicitly set monitoring status to Stopped ---
    const stopMonitoringApiCall = async (patientId: string) => {
        try {
            await fetch(`/api/monitoring/${patientId}/stop`, { method: "POST" });
        } catch (error) {
            console.error("Error setting monitoring status to Stopped on backend:", error);
        }
    };

  // Start/stop monitoring (Polling loop)
  useEffect(() => {
    if (isMonitoring && selectedPatient) {
      // Clear previous AI analysis when monitoring starts/changes patient
      setAiAnalysisResult(null); 
      
      // Run initial fetch/send immediately
      const runCycle = () => {
          simulateAndSendVitals(selectedPatient); // 1. Send new data (sets status to Monitoring)
          fetchVitals(); // 2. Fetch the newly stored data (and history)
          checkAnomalies(); // 3. Check anomalies on the latest data
      };
      
      runCycle(); 

      // Set up interval for polling and sending data
      const interval = setInterval(runCycle, 5000); 

      return () => clearInterval(interval);
    } else if (!isMonitoring && selectedPatient) {
        // 💥 When monitoring is stopped, call the API to set status to 'Stopped' 💥
        stopMonitoringApiCall(selectedPatient);
    }
  }, [isMonitoring, selectedPatient]);

  // Fetch available patients
  const fetchPatients = async () => {
    try {
      const storedUser = localStorage.getItem("user");
      let doctorEmail = "";

      if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        doctorEmail = userObj.email || "";
      } 
      catch (error) {
        console.error("Error parsing user data from localStorage:", error);
      }
      }
      const response = await fetch(`/api/patients?doctorEmail=${encodeURIComponent(doctorEmail)}`);

      if (response.ok) {
        const data = await response.json();
        const filteredPatients = 
        Array.isArray(data)? data.filter((p: any) => p.supervisingDoctorEmail === doctorEmail): [];
        setAvailablePatients(filteredPatients.map((p: any) => ({ id: p.id, name: p.name })));
        if (filteredPatients.length > 0 && !selectedPatient) {
          setSelectedPatient(filteredPatients[0].id);
        }
      } else {
        console.error("Failed to fetch patients");
        setAvailablePatients([]);
    }
  } catch (error) {
      console.error("Error fetching patients:", error);
    }
  };

  // Initial data fetch
  useEffect(() => {
    fetchPatients();
  }, []);

  useEffect(() => {
    if (selectedPatient) {
      // Clear existing data/status when patient changes before monitoring starts
      setVitalsData([]);
      setLatestVitals(null);
      setAnomalyStatus(null);
      setAiAnalysisResult(null);
      // Automatically run fetchVitals once to populate initial screen with historical data
      fetchVitals(); 
    }
  }, [selectedPatient]);

  const getVitalStatus = (type: string, value: number) => {
    switch (type) {
      case "bpm":
        if (value < 50 || value > 120) return "critical";
        if (value < 60 || value > 100) return "warning";
        return "normal";
      case "spo2":
        if (value < 90) return "critical";
        if (value < 95) return "warning";
        return "normal";
      case "temperature":
        if (value > 38.0) return "critical";
        if (value > 37.5) return "warning";
        return "normal";
      default:
        return "normal";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "critical":
        return "text-red-600";
      case "warning":
        return "text-yellow-600";
      default:
        return "text-green-600";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "critical":
        return <AlertTriangle className="h-4 w-4 text-red-600" />;
      case "warning":
        return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
      default:
        return <CheckCircle className="h-4 w-4 text-green-600" />;
    }
  };
  
  const getRiskColor = (risk: string) => {
    switch (risk) {
      case "High":
        return "bg-red-100 text-red-700";
      case "Moderate":
        return "bg-yellow-100 text-yellow-700";
      default:
        return "bg-green-100 text-green-700";
    }
  };


  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Live Monitoring</h2>
          <p className="text-muted-foreground">Real-time patient vital signs and anomaly detection</p>
        </div>
        
        <div className="flex items-center space-x-4">
          <select
            value={selectedPatient}
            onChange={(e) => setSelectedPatient(e.target.value)}
            className="px-3 py-2 border rounded-md"
            disabled={availablePatients.length === 0 || isMonitoring}
          >
            <option value="">Select a patient</option>
            {availablePatients.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.name}
              </option>
            ))}
          </select>
          
          <Button
            onClick={() => setIsMonitoring(!isMonitoring)}
            className={isMonitoring ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"}
            disabled={!selectedPatient}
          >
            {isMonitoring ? "Stop Monitoring" : "Start Monitoring"}
          </Button>
        </div>
      </div>

      {/* Anomaly Status */}
      {anomalyStatus && (
        <Card className={anomalyStatus.is_anomaly ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"}>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              {anomalyStatus.is_anomaly ? (
                <AlertTriangle className="h-5 w-5 text-red-600" />
              ) : (
                <CheckCircle className="h-5 w-5 text-green-600" />
              )}
              <span>Anomaly Detection Status (Latest Data)</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Status</p>
                <Badge className={anomalyStatus.is_anomaly ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}>
                  {anomalyStatus.is_anomaly ? "Anomaly Detected" : "Normal"}
                </Badge>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Reconstruction Error</p>
                <p className="font-medium">{anomalyStatus.reconstruction_error.toFixed(4)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Threshold</p>
                <p className="font-medium">{anomalyStatus.threshold.toFixed(4)}</p>
              </div>
            </div>
            
            {Object.keys(anomalyStatus.rule_based_anomalies).length > 0 && (
              <div className="mt-4">
                <p className="text-sm text-muted-foreground mb-2">Rule-based Alerts:</p>
                <div className="space-y-1">
                  {Object.entries(anomalyStatus.rule_based_anomalies).map(([key, message]) => (
                    <Badge key={key} variant="destructive" className="mr-2">
                      {message}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* No patients message */}
      {availablePatients.length === 0 && (
        <Card>
          <CardContent className="text-center py-12">
            <div className="text-gray-400 mb-4">
              <Activity className="h-16 w-16 mx-auto" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No patients available</h3>
            <p className="text-gray-500">Add patients to start monitoring their vital signs.</p>
          </CardContent>
        </Card>
      )}

      {/* Current Vitals */}
      {latestVitals && selectedPatient && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Heart Rate</CardTitle>
              <Heart className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{latestVitals.bpm}</div>
              <p className="text-xs text-muted-foreground">BPM</p>
              <div className="flex items-center mt-2">
                {getStatusIcon(getVitalStatus("bpm", latestVitals.bpm))}
                <span className={`ml-2 text-sm ${getStatusColor(getVitalStatus("bpm", latestVitals.bpm))}`}>
                  {getVitalStatus("bpm", latestVitals.bpm)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Blood Oxygen</CardTitle>
              <Droplets className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{latestVitals.spo2}</div>
              <p className="text-xs text-muted-foreground">SpO2%</p>
              <div className="flex items-center mt-2">
                {getStatusIcon(getVitalStatus("spo2", latestVitals.spo2))}
                <span className={`ml-2 text-sm ${getStatusColor(getVitalStatus("spo2", latestVitals.spo2))}`}>
                  {getVitalStatus("spo2", latestVitals.spo2)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Temperature</CardTitle>
              <Thermometer className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{latestVitals.temperature}</div>
              <p className="text-xs text-muted-foreground">°C</p>
              <div className="flex items-center mt-2">
                {getStatusIcon(getVitalStatus("temperature", latestVitals.temperature))}
                <span className={`ml-2 text-sm ${getStatusColor(getVitalStatus("temperature", latestVitals.temperature))}`}>
                  {getVitalStatus("temperature", latestVitals.temperature)}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Vitals Chart */}
      {vitalsData.length > 0 && selectedPatient && (
        <Card>
          <CardHeader>
            <CardTitle>Vital Signs Trend (BPM, SpO2, Temp)</CardTitle>
            <CardDescription>Last 24 hours of key vital signs data</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={vitalsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="timestamp" 
                  tickFormatter={(value) => new Date(value).toLocaleTimeString()}
                />
                <YAxis />
                <Tooltip 
                  labelFormatter={(value) => new Date(value).toLocaleString()}
                />
                <Line 
                  type="monotone" 
                  dataKey="bpm" 
                  stroke="#8884d8" 
                  strokeWidth={2}
                  name="Heart Rate (BPM)"
                />
                <Line 
                  type="monotone" 
                  dataKey="spo2" 
                  stroke="#82ca9d" 
                  strokeWidth={2}
                  name="SpO2 (%)"
                />
                <Line 
                  type="monotone" 
                  dataKey="temperature" 
                  stroke="#ffc658" 
                  strokeWidth={2}
                  name="Temperature (°C)"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
      
      {/* NEW ECG Chart */}
      {vitalsData.length > 0 && selectedPatient && vitalsData.some(d => d.ecg !== undefined) && (
        <Card>
          <CardHeader>
            <CardTitle>ECG Value Trend</CardTitle>
            <CardDescription>Raw ECG measurement trend</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={150}>
              <LineChart data={vitalsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="timestamp" 
                  tickFormatter={(value) => new Date(value).toLocaleTimeString()}
                />
                <YAxis domain={['auto', 'auto']} />
                <Tooltip 
                  labelFormatter={(value) => new Date(value).toLocaleString()}
                />
                <Line 
                  type="monotone" 
                  dataKey="ecg" 
                  stroke="#000000" // Black for high visibility
                  strokeWidth={1}
                  dot={false} // Typically, raw ECG data shouldn't show dots
                  name="ECG Value"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Combined AI Analysis Card (Analyzer + Detailed Report) - MOVED TO THE END */}
      <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-xl">
              <Brain className="h-6 w-6 text-purple-600" />
              <span>AI Health Analyzer & Report</span>
            </CardTitle>
            <CardDescription>
              Run a comprehensive analysis based on the patient's entire vital sign history.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
              <Button 
                  onClick={handleAnalyze} 
                  disabled={!selectedPatient || isAnalyzing}
              >
                  {isAnalyzing ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Analyzing...
                      </>
                  ) : (
                      <>
                        <Brain className="h-4 w-4 mr-2" />
                        Run Comprehensive Analysis
                      </>
                  )}
              </Button>
              
              {aiAnalysisResult && (
                <div className="space-y-4 pt-4 border-t">
                    <h3 className="text-lg font-bold">Analysis Summary</h3>
                    <div className="flex items-center space-x-2">
                        <p className="text-lg font-semibold">Overall Risk Level:</p>
                        <Badge className={getRiskColor(aiAnalysisResult.riskLevel)}>{aiAnalysisResult.riskLevel}</Badge>
                    </div>
                    {/* Applying the corrected font treatment (sans-serif, readable) */}
                    <p 
                        className="whitespace-pre-wrap text-base leading-relaxed p-4 border rounded-lg bg-gray-50" 
                        dangerouslySetInnerHTML={{ __html: aiAnalysisResult.summary.replace(/\n\n/g, '<br><br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }}
                    />
                </div>
              )}
          </CardContent>
      </Card>
    </div>
  );
}