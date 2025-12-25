import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { TrendingUp, TrendingDown, Activity, Heart, AlertTriangle, Users } from "lucide-react";

// Updated interface to match the new backend response structure
interface AnalyticsData {
  totalPatients: number;
  activeAlerts: number;
  avgHeartRate: number;
  systemStatus: string;
  anomalyRate: number;
  avgTemperature: number;
  avgSpO2: number;
  totalDataPoints: number; // Added new field
  
  // New fields for charts
  patientStatusCounts: { [key: string]: number };
  alertTypeCounts: { [key: string]: number };
  heartRateHistory: { name: string; value: number }[];
}

interface ChartData {
  name: string;
  value: number;
  color: string;
}

// Function to fetch real data from the backend
const fetchAnalyticsData = async (): Promise<AnalyticsData | null> => {
  const BACKEND_URL = "/api/dashboard/summary"; 

  try {
    const response = await fetch(BACKEND_URL);
    if (!response.ok) {
      console.error(`HTTP error! status: ${response.status}`);
      return null;
    }
    const data: AnalyticsData = await response.json();
    return data;
  } catch (error) {
    console.error("Failed to fetch analytics data:", error);
    return null; 
  }
};


export function Analytics() {
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch real analytics data
  useEffect(() => {
    const loadData = async () => {
      const data = await fetchAnalyticsData();
      if (data) {
        setAnalyticsData(data);
      }
      setIsLoading(false);
    };
    
    loadData();

    // Set up polling for updates every 30 seconds
    const intervalId = setInterval(loadData, 30000); 

    return () => clearInterval(intervalId); // Cleanup interval
  }, []);

  // --- Data Transformation Functions (replacing mock data) ---

  // 1. Process Patient Status Data
  const getPatientStatusData = (): ChartData[] => {
    if (!analyticsData) return [];
    
    // Define a consistent color scheme for statuses
    const colorMap: { [key: string]: string } = {
      "Stable": "#10b981",
      "Monitoring": "#f59e0b",
      "Critical": "#ef4444",
    };

    return Object.entries(analyticsData.patientStatusCounts)
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({
        name,
        value,
        color: colorMap[name] || "#6b7280" // Default grey for unknown status
      }));
  };

  // 2. Process Anomaly Distribution Data
  const getAnomalyData = (): ChartData[] => {
    if (!analyticsData || analyticsData.totalDataPoints === 0) {
      return [{ name: "Normal", value: 100, color: "#10b981" }]; // Default to 100% normal if no data
    }

    const anomalyValue = analyticsData.anomalyRate;
    const normalValue = 100 - anomalyValue;

    return [
      { name: "Normal", value: parseFloat(normalValue.toFixed(1)), color: "#10b981" },
      { name: "Anomalies", value: parseFloat(anomalyValue.toFixed(1)), color: "#ef4444" },
    ];
  };

  // 3. Process Alert Types Data
  const getAlertTypesData = (): ChartData[] => {
    if (!analyticsData) return [];
    
    // Define clean names and a consistent color scheme for alert types
    const typeColorMap: { [key: string]: { name: string, color: string } } = {
      "high_heart_rate": { name: "Heart Rate", color: "#ef4444" },
      "high_temperature": { name: "Temperature", color: "#f59e0b" },
      "low_spo2": { name: "SpO2", color: "#3b82f6" },
      "ml_anomaly": { name: "ML Anomaly", color: "#8b5cf6" },
      "fall_detected": { name: "Fall Detected", color: "#6b7280" },
      "other": { name: "Other", color: "#6b7280" },
    };

    return Object.entries(analyticsData.alertTypeCounts)
      .filter(([, value]) => value > 0)
      .map(([key, value]) => {
        const typeInfo = typeColorMap[key] || typeColorMap.other;
        return {
          name: typeInfo.name,
          value,
          color: typeInfo.color
        };
      })
      .sort((a, b) => b.value - a.value); // Sort by value descending
  };
  
  // Assign dynamic data variables
  const patientStatusData = getPatientStatusData();
  const anomalyData = getAnomalyData();
  const alertTypesData = getAlertTypesData();
  const heartRateData = analyticsData?.heartRateHistory || [];


  // --- Loading State ---
  if (isLoading || analyticsData === null) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Activity className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p>Loading analytics from backend...</p>
        </div>
      </div>
    );
  }

  // Determine trend indicators (can be simplified or expanded)
  // For simplicity, we'll keep the mock trend indicators, but show how to derive them dynamically
  const isHeartRateTrendingUp = heartRateData.length > 1 && heartRateData[heartRateData.length - 1].value > heartRateData[0].value;
  const trendIcon = isHeartRateTrendingUp ? <TrendingUp className="h-4 w-4 text-green-600" /> : <TrendingDown className="h-4 w-4 text-red-600" />;
  const trendColor = isHeartRateTrendingUp ? "text-green-600" : "text-red-600";


  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Analytics & Reports</h2>
        <p className="text-muted-foreground">Comprehensive insights into patient monitoring and system performance</p>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Users className="h-4 w-4 text-blue-600" />
              <div>
                <p className="text-sm text-muted-foreground">Total Patients</p>
                <p className="text-2xl font-bold">{analyticsData.totalPatients}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <div>
                <p className="text-sm text-muted-foreground">Active Alerts</p>
                <p className="text-2xl font-bold text-red-600">{analyticsData.activeAlerts}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <TrendingUp className="h-4 w-4 text-purple-600" />
              <div>
                <p className="text-sm text-muted-foreground">Anomaly Rate</p>
                <p className="text-2xl font-bold">{analyticsData.anomalyRate}%</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Heart Rate Trend */}
        

        {/* Anomaly Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Anomaly Distribution</CardTitle>
            <CardDescription>Normal vs anomalous readings based on recent data</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={anomalyData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {anomalyData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex justify-center space-x-4 mt-4">
              {anomalyData.map((item, index) => (
                <div key={index} className="flex items-center space-x-2">
                  <div 
                    className="w-3 h-3 rounded-full" 
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-sm">{item.name}: {item.value}%</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Patient Status Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Patient Status Distribution</CardTitle>
            <CardDescription>Current status of all monitored patients</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={patientStatusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {patientStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex justify-center space-x-4 mt-4">
              {patientStatusData.map((item, index) => (
                <div key={index} className="flex items-center space-x-2">
                  <div 
                    className="w-3 h-3 rounded-full" 
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-sm">{item.name}: {item.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Alert Types Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Alert Types Distribution</CardTitle>
            <CardDescription>Breakdown of all recorded alert types</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={alertTypesData} layout="horizontal">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" width={100} />
                <Tooltip />
                <Bar dataKey="value" fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Summary Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        

        <Card>
          <CardHeader>
            <CardTitle>System Performance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">System Status</span>
              <Badge className={analyticsData.systemStatus === "Online" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                {analyticsData.systemStatus}
              </Badge>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Anomaly Detection Rate</span>
              <span className="font-medium">{analyticsData.anomalyRate}%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Data Points Processed</span>
              {/* Use actual data point count from backend, format with commas */}
              <span className="font-medium">{analyticsData.totalDataPoints.toLocaleString()}</span> 
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Trends (Sample)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Dynamic Heart Rate Trend Indicator */}
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Heart Rate Trend</span>
              <div className="flex items-center space-x-1">
                {trendIcon}
                <span className={`text-sm ${trendColor}`}>{isHeartRateTrendingUp ? "Up" : "Down"}</span>
              </div>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Active Alerts</span>
              <div className="flex items-center space-x-1">
                {/* Simplified trend based on active alerts */}
                {analyticsData.activeAlerts > 5 ? <TrendingUp className="h-4 w-4 text-red-600" /> : <TrendingDown className="h-4 w-4 text-green-600" />}
                <span className={`text-sm ${analyticsData.activeAlerts > 5 ? "text-red-600" : "text-green-600"}`}>
                  {analyticsData.activeAlerts}
                </span>
              </div>
            </div>
            
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">System Uptime</span>
              <span className="font-medium text-green-600">99.9%</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}