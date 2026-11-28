import React from 'react';
import { Shield } from 'lucide-react';

export const LoadingScreen: React.FC = () => {
  return (
    <div className="absolute inset-0 bg-gradient-to-b from-gray-900 to-black flex items-center justify-center">
      <div className="text-center space-y-6">
        <div className="flex justify-center">
          <Shield className="w-16 h-16 text-green-400 animate-pulse" />
        </div>
        
        <div className="space-y-2">
          <h1 className="text-4xl font-bold text-white font-mono">AIR DEFENSE</h1>
          <div className="text-green-400 font-mono">SYSTEM INITIALIZING...</div>
        </div>
        
        <div className="w-64 h-2 bg-gray-800 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-green-600 to-green-400 animate-pulse" />
        </div>
        
        <div className="text-gray-400 text-sm font-mono space-y-1">
          <div>Loading 3D Assets...</div>
          <div>Initializing Weapon Systems...</div>
          <div>Calibrating Targeting Computer...</div>
        </div>
      </div>
    </div>
  );
};