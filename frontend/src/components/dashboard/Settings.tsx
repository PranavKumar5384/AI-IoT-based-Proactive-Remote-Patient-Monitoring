import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Settings as SettingsIcon, Save, XCircle, CheckCircle, Upload } from "lucide-react";
import { toast } from "sonner";

// --- TEMPORARY DIALOG/SELECT PLACEHOLDERS (Replace with your actual components) ---
const Dialog = ({ isOpen, onClose, children }: any) => isOpen ? (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white p-6 rounded-lg w-full max-w-md shadow-2xl space-y-4">
            {children}
            <div className="flex justify-end">
                <Button variant="outline" onClick={onClose}>Close</Button>
            </div>
        </div>
    </div>
) : null;
// Assume PatientSelect is a Shadcn/UI or similar custom Select component
const PatientSelect = ({ value, onChange, patients }: any) => (
    <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 border rounded-md"
    >
        <option value="">Select a patient to export</option>
        {patients.map((p: any) => (
            <option key={p.id} value={p.id}>
                {p.name}
            </option>
        ))}
    </select>
);
// --------------------------------------------------------------------------------

// Define interface for the system status data expected from /api/system/status
interface SystemStatus {
    ml_model_status: string;
    firebase_status: string;
    api_status: string;
    current_threshold?: number;
}

interface Patient {
    id: string;
    name: string;
    supervisingDoctorEmail: string;
}


export function Settings() {
  const [threshold, setThreshold] = useState<number>(0.1);
  const [isLoading, setIsLoading] = useState(true); 
  const [isSaving, setIsSaving] = useState(false);
  
  // New States for Export Feature
  const [isExporting, setIsExporting] = useState(false); 
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [availablePatients, setAvailablePatients] = useState<Patient[]>([]);
  const [exportPatientId, setExportPatientId] = useState<string>("");

  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
      ml_model_status: "Loading...",
      firebase_status: "Loading...",
      api_status: "Loading...",
  });

  // --- Data Fetching ---

  useEffect(() => {
    const loadAllSettings = async () => {
        setIsLoading(true);
        await Promise.all([fetchThreshold(), fetchSystemStatus(), fetchPatients()]); // Fetch patients initially
        setIsLoading(false);
    };
    loadAllSettings();
  }, []);
  
  const fetchPatients = async () => {
    try {
      const storedUser = localStorage.getItem("user");
      let doctorEmail = "";

      if (storedUser) {
        try {
          const userObj = JSON.parse(storedUser);
          doctorEmail = userObj.email || "";
        } catch (error) {
          console.error("Error parsing user data from localStorage:", error);
        }
      }
      
      // Fetch all patients (backend should filter by doctorEmail if query param is passed)
      const response = await fetch(`/api/patients?doctorEmail=${encodeURIComponent(doctorEmail)}`);

      if (response.ok) {
        const data: Patient[] = await response.json();
        // Frontend filtering as a safety measure, assuming backend filters by doctorEmail
        const supervisedPatients = data.filter(p => p.supervisingDoctorEmail === doctorEmail); 
        setAvailablePatients(supervisedPatients);
      } else {
        console.error("Failed to fetch supervised patients");
        setAvailablePatients([]);
      }
    } catch (error) {
      console.error("Error fetching patients for export:", error);
    }
  };

  const fetchThreshold = async () => {
    // ... (same as original fetchThreshold) ...
    try {
      const response = await fetch("/api/settings/threshold");
      if (response.ok) {
        const data = await response.json();
        setThreshold(data.threshold);
      }
    } catch (error) {
      console.error("Error fetching initial threshold:", error);
      setThreshold(0.1); 
    }
  };

  const fetchSystemStatus = async () => {
    // ... (same as original fetchSystemStatus) ...
    try {
        const response = await fetch("/api/system/status");
        if (response.ok) {
            const data: SystemStatus = await response.json();
            setSystemStatus(data);
            if (data.current_threshold) {
                setThreshold(data.current_threshold);
            }
        } else {
            setSystemStatus(prev => ({ ...prev, api_status: "Down" }));
        }
    } catch (error) {
        console.error("Error fetching system status:", error);
        setSystemStatus(prev => ({ ...prev, api_status: "Offline" }));
    }
  };

  // --- Export Logic ---

  const executeExport = async (patientId: string) => {
    setIsExporting(true);
    setIsModalOpen(false); // Close modal on export start
    toast.info(`Starting export for patient ${patientId}...`);

    try {
      const response = await fetch(`/api/patients/${patientId}/export`);
      
      if (!response.ok) {
        const errorText = await response.text();
        toast.error(`Export failed: ${response.statusText}. Error: ${errorText.slice(0, 100)}...`);
        return;
      }

      // 1. Get filename
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `patient_${patientId}_data.csv`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?(.+)"?/);
        if (match && match[1]) {
          filename = match[1];
        }
      }
      
      // 2. Trigger file download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      
      toast.success(`Data exported successfully as ${filename}`);

    } catch (error) {
      console.error("Error during data export:", error);
      toast.error("Network error during export.");
    } finally {
      setIsExporting(false);
      setExportPatientId(""); // Reset selection
    }
  };

  // --- UI Helpers ---

  const handleSaveThreshold = async () => {
    // ... (same as original handleSaveThreshold) ...
    setIsSaving(true);
    try {
      const response = await fetch("/api/settings/threshold", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ threshold }),
      });

      if (response.ok) {
        const data = await response.json();
        setThreshold(data.threshold);
        toast.success("Threshold updated successfully");
      } else {
        toast.error("Failed to update threshold");
      }
    } catch (error) {
      console.error("Error updating threshold:", error);
      toast.error("Error updating threshold");
    } finally {
      setIsSaving(false);
    }
  };


  const getThresholdStatus = (value: number) => {
    // ... (same as original getThresholdStatus) ...
    if (value < 0.05) return { status: "Low", color: "bg-green-100 text-green-700", description: "More sensitive - detects more anomalies" };
    if (value > 0.15) return { status: "High", color: "bg-red-100 text-red-700", description: "Less sensitive - detects fewer anomalies" };
    return { status: "Normal", color: "bg-blue-100 text-blue-700", description: "Balanced sensitivity" };
  };

  const thresholdInfo = getThresholdStatus(threshold);

  const renderStatus = (statusText: string) => {
    const isSuccess = statusText.includes("Loaded") || statusText.includes("Connected") || statusText.includes("Running");
    const Icon = isSuccess ? CheckCircle : XCircle;
    const color = isSuccess ? "text-green-600" : "text-red-600";
    
    return (
        <div className="flex items-center space-x-2">
            <Icon className={`h-4 w-4 ${color}`} />
            <span className="text-sm">{statusText}</span>
        </div>
    );
  };
  
  if (isLoading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <SettingsIcon className="h-8 w-8 animate-spin mx-auto mb-4" />
            <p>Loading system settings...</p>
          </div>
        </div>
      );
  }

  return (
    <div className="space-y-6">
      
      {/* --- Export Patient Dialog/Modal --- */}
      <Dialog isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
        <CardHeader className="p-0">
            <CardTitle className="flex items-center space-x-2">
                <Upload className="h-5 w-5" />
                <span>Export Patient Data</span>
            </CardTitle>
            <CardDescription>Select a patient managed by you to download their full sensor history.</CardDescription>
        </CardHeader>

        <div className="space-y-4 pt-4">
            <Label>Patient Selection</Label>
            {availablePatients.length > 0 ? (
                <PatientSelect 
                    value={exportPatientId}
                    onChange={setExportPatientId}
                    patients={availablePatients}
                />
            ) : (
                <p className="text-sm text-red-500">No supervised patients found to export.</p>
            )}

            <Button
                onClick={() => executeExport(exportPatientId)}
                disabled={!exportPatientId || isExporting}
                className="w-full"
            >
                {isExporting ? "Preparing Download..." : "Export to CSV"}
            </Button>
        </div>
      </Dialog>
      {/* ----------------------------------- */}

      <div>
        <h2 className="text-2xl font-bold">System Settings</h2>
        <p className="text-muted-foreground">Configure system parameters and monitoring thresholds</p>
      </div>

      {/* Anomaly Detection Threshold Card (Unchanged) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <SettingsIcon className="h-5 w-5" />
            <span>Anomaly Detection Threshold</span>
          </CardTitle>
          <CardDescription>
            Adjust the sensitivity of the LSTM Autoencoder for anomaly detection
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="threshold">Threshold Value</Label>
                <Input
                  id="threshold"
                  type="number"
                  step="0.001"
                  value={threshold}
                  onChange={(e) => setThreshold(parseFloat(e.target.value))}
                  placeholder="Enter threshold value"
                />
                <p className="text-sm text-muted-foreground mt-1">
                  Lower values = more sensitive, Higher values = less sensitive
                </p>
              </div>
              
              <div className="flex items-center space-x-2">
                <Badge className={thresholdInfo.color}>
                  {thresholdInfo.status}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {thresholdInfo.description}
                </span>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="p-4 bg-blue-50 rounded-lg">
                <h4 className="font-medium text-blue-900 mb-2">How it works:</h4>
                <ul className="text-sm text-blue-800 space-y-1">
                  <li>• The LSTM Autoencoder reconstructs sensor data</li>
                  <li>• Reconstruction error is compared to this threshold</li>
                  <li>• Errors above threshold = anomaly detected</li>
                  <li>• Current threshold: {threshold.toFixed(6)}</li> 
                </ul>
              </div>
              
              <Button 
                onClick={handleSaveThreshold}
                disabled={isSaving}
                className="w-full"
              >
                {isSaving ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Save Threshold
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* System Information Card (Dynamic Status) */}
      <Card>
        <CardHeader>
          <CardTitle>System Information</CardTitle>
          <CardDescription>Current system status and configuration</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <h4 className="font-medium mb-2">ML Model Status</h4>
                {renderStatus(systemStatus.ml_model_status)}
              </div>
              
              <div>
                <h4 className="font-medium mb-2">Data Storage</h4>
                {renderStatus(systemStatus.firebase_status)}
              </div>
              
              <div>
                <h4 className="font-medium mb-2">API Status</h4>
                {renderStatus(systemStatus.api_status)}
              </div>
            </div>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-medium mb-2">Monitoring Features</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• Real-time vital signs monitoring</li>
                  <li>• AI-powered anomaly detection</li>
                  <li>• Rule-based health alerts</li>
                  <li>• Patient management system</li>
                </ul>
              </div>
              
              <div>
                <h4 className="font-medium mb-2">Supported Sensors</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• Heart Rate (BPM)</li>
                  <li>• Blood Oxygen (SpO2)</li>
                  <li>• Temperature</li>
                  <li>• Accelerometer (Fall detection)</li>
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Actions Card (Updated Export Action) */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common system operations</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Button variant="outline" onClick={fetchSystemStatus}>
              Refresh System Status
            </Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Restart Frontend (Page Reload)
            </Button>
            <Button 
                onClick={() => setIsModalOpen(true)} // Open the modal on click
                disabled={isExporting} 
                variant="default"
            >
                {isExporting ? (
                    <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Exporting...
                    </>
                ) : (
                    <>
                        <Upload className="h-4 w-4 mr-2"/>
                        Export Patient Data 
                    </>
                )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}