import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, AlertTriangle, Heart, Activity, TrendingUp, Clock } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";

// Extend the interface to include dynamic chart data fields
interface DashboardSummary {
  totalPatients: number;
  totalDoctors: number;
  activeAlerts: number;
  avgHeartRate: number;
  avgTemperature: number;
  avgSpO2: number;
  anomalyRate: number;
  systemStatus: string;
  lastUpdate: string;
  // Fields added in previous backend response
  heartRateHistory?: { name: string; value: number }[]; // Used for Heart Rate Trend
  alertTypeCounts?: { [key: string]: number }; // Used for Alert Trend distribution
}

// NOTE: The onNavigate prop is no longer strictly necessary since Quick Actions are removed, 
// but is kept as a prop for future-proofing if other navigation elements are added.
interface DashboardOverviewProps {
  onNavigate: (route: string) => void;
}

export function DashboardOverview({ onNavigate }: DashboardOverviewProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Initial fetch and setup polling
    fetchDashboardSummary();
    const intervalId = setInterval(fetchDashboardSummary, 30000); // Poll every 30 seconds
    return () => clearInterval(intervalId);
  }, []);

  const fetchDashboardSummary = async () => {
    try {
      const response = await fetch("/api/dashboard/summary");
      if (response.ok) {
        const data: DashboardSummary = await response.json();
        setSummary(data);
      } else {
        // Fallback to empty data on API failure
        setSummary({
          totalPatients: 0,
          totalDoctors: 0,
          activeAlerts: 0,
          avgHeartRate: 0,
          avgTemperature: 0,
          avgSpO2: 0,
          anomalyRate: 0,
          systemStatus: "Degraded",
          lastUpdate: new Date().toISOString(),
          heartRateHistory: [],
          alertTypeCounts: {}
        });
      }
    } catch (error) {
      console.error("Error fetching dashboard summary:", error);
      // Use empty data as fallback on network error
      setSummary({
        totalPatients: 0,
        totalDoctors: 0,
        activeAlerts: 0,
        avgHeartRate: 0,
        avgTemperature: 0,
        avgSpO2: 0,
        anomalyRate: 0,
        systemStatus: "Offline",
        lastUpdate: new Date().toISOString(),
        heartRateHistory: [],
        alertTypeCounts: {}
      });
    } finally {
      setIsLoading(false);
    }
  };

  // --- Dynamic Chart Data Preparation ---
  const heartRateData = summary?.heartRateHistory || [];

  const alertTrendData = summary?.alertTypeCounts ? 
    Object.entries(summary.alertTypeCounts)
      .map(([name, alerts]) => ({ name: name.replace(/_/g, ' '), alerts })) // Clean up key names for display
      .filter(item => item.alerts > 0)
    : [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Activity className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  // Helper for system status badge color
  const statusColor = summary?.systemStatus === "Online" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Dashboard Overview</h2>
        <p className="text-muted-foreground">Real-time monitoring and system status</p>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Patients</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalPatients || 0}</div>
            <p className="text-xs text-muted-foreground">Currently monitored</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Doctors</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalDoctors || 0}</div>
            <p className="text-xs text-muted-foreground">Registered doctors</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Alerts</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{summary?.activeAlerts || 0}</div>
            <p className="text-xs text-muted-foreground">Requiring attention</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Anomaly Rate</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.anomalyRate || 0}%</div>
            <p className="text-xs text-muted-foreground">ML detection rate</p>
          </CardContent>
        </Card>
      </div>

      {/* System Status & Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>System Status</CardTitle>
            <CardDescription>Current system health and key vital averages</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">System Status</span>
              <Badge className={statusColor}>
                {summary?.systemStatus}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Last Update</span>
              <div className="flex items-center space-x-2">
                <Clock className="h-3 w-3" />
                <span className="text-xs text-muted-foreground">
                  {summary?.lastUpdate ? new Date(summary.lastUpdate).toLocaleTimeString() : "N/A"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        
      </div>

      {/* Alert Trends */}
      <Card>
        <CardHeader>
          <CardTitle>Alert Distribution</CardTitle>
          <CardDescription>Count of alert types recorded</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={alertTrendData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="alerts" fill="#f59e0b" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}