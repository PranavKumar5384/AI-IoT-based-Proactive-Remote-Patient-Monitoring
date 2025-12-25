import { Bell, Search, User, Activity, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";

interface HeaderProps {
  user?: any;
}

export function Header({ user }: HeaderProps) {
  const navigate = useNavigate();
  const [activeAlertCount, setActiveAlertCount] = useState(0);

  const fetchAlertCount = async () => {
    try {
      // Use the existing summary endpoint which returns activeAlerts
      const response = await fetch("/api/dashboard/summary"); 
      if (response.ok) {
        const data = await response.json();
        console.log(data);
        setActiveAlertCount(data.activeAlerts || 0);
      }
    } catch (error) {
      console.error("Error fetching active alert count:", error);
    }
  };

  useEffect(() => {
    fetchAlertCount();
    // Set up polling for real-time updates every 15 seconds
    const intervalId = setInterval(fetchAlertCount, 15000); 
    return () => clearInterval(intervalId);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    navigate("/login");
  };
  
  return (
    <header className="bg-card border-b border-border px-6 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <Activity className="h-8 w-8 text-blue-600" />
            <h1 className="text-2xl font-bold text-foreground">Vital Aid</h1>
          </div>
          <Badge variant="secondary" className="bg-green-100 text-green-700">
            Live Monitoring
          </Badge>
        </div>
        
        <div className="flex items-center space-x-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input 
              placeholder="Search patients..." 
              className="pl-10 w-64"
            />
          </div>
          
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="h-5 w-5" />
            {/* Display dynamic alert count */}
            {activeAlertCount > 0 && (
                <Badge 
                variant="destructive" 
                className="absolute -top-1 -right-1 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs"
                >
                {activeAlertCount}
                </Badge>
            )}
          </Button>
          
          <div className="flex items-center space-x-2">
            <span className="text-sm text-muted-foreground">
              Welcome, {user?.name || "User"}
            </span>
            <Button variant="ghost" size="icon" onClick={handleLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}