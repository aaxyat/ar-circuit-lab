import {
  buildCloudServer,
  buildDesktopPC,
  buildDip14Gate,
  buildNetworkSwitch,
  buildWifiRouter,
} from './hologram3d/networkingLogic.js';
import {
  buildArduinoUno,
  buildBattery9V,
  buildRaspberryPi,
  buildSolarPanel,
} from './hologram3d/powerCompute.js';
import {
  buildDcMotor,
  buildLedBulb,
  buildNpnTransistor,
  buildPiezoBuzzer,
  buildPirSensor,
  buildPushButton,
  buildResistor220,
  buildTempSensor,
} from './hologram3d/sensorsActuators.js';

export function buildComponent3D(type) {
  switch (type) {
    case 'battery_9v':
      return buildBattery9V();
    case 'solar_panel':
      return buildSolarPanel();
    case 'arduino_uno':
      return buildArduinoUno();
    case 'raspberry_pi':
      return buildRaspberryPi();
    case 'push_button':
      return buildPushButton();
    case 'pir_sensor':
      return buildPirSensor();
    case 'temp_sensor':
      return buildTempSensor();
    case 'resistor_220':
      return buildResistor220();
    case 'led_bulb':
      return buildLedBulb();
    case 'dc_motor':
      return buildDcMotor();
    case 'piezo_buzzer':
      return buildPiezoBuzzer();
    case 'wifi_router':
      return buildWifiRouter();
    case 'network_switch':
      return buildNetworkSwitch();
    case 'desktop_pc':
      return buildDesktopPC();
    case 'cloud_server':
      return buildCloudServer();
    case 'and_gate':
      return buildDip14Gate('74HC08N', 'QUAD AND GATE', '#22d3ee');
    case 'or_gate':
      return buildDip14Gate('74HC32N', 'QUAD OR GATE', '#38d9a9');
    case 'not_gate':
      return buildDip14Gate('74HC04N', 'HEX INVERTER', '#22d3ee');
    case 'xor_gate':
      return buildDip14Gate('74HC86N', 'QUAD XOR GATE', '#60a5fa');
    case 'npn_transistor':
      return buildNpnTransistor();
    default:
      return buildDip14Gate(type.toUpperCase(), 'COMPONENT', '#22d3ee');
  }
}
