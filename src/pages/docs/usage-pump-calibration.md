---
layout: ../../layouts/Layout.astro
title: Pump Flow Calibration
description: "GaggiMate pump flow calibration: match the estimated pump flow to your pump with a Bluetooth scale or an ordinary kitchen scale."
section: Usage
order: 22
---

GaggiMate Pro has no flow meter. It estimates the flow from the pressure and the pump power, with two numbers: how much water the pump delivers at 1 bar and at 9 bar.
The default numbers fit a typical pump. The calibration measures yours.

The estimate is used for phases with a flow target, for the "Water pumped" stop condition, and for the flow in the shot graph. In nightly builds it is also used for weight targets when no scale is connected.

The calibration is on the [Settings page](http://gaggimate.local/settings), in the *Calibration* tab. There are two ways:

- **Kitchen scale:** any scale that shows grams. You type in what it shows.
- **Bluetooth scale:** a scale connected to GaggiMate. One run, nothing to type.

## With a kitchen scale

You need:

- a kitchen scale, ideally one that shows 0.1 g
- a jug of at least 0.7 l that fits under the steam wand
- a full water tank

Start with a cold machine: the water comes out of the steam wand at boiler temperature. The runs heat the boiler to 30 °C at most, and the machine goes to Standby after each one.

Keep the *Calibration* tab open and the phone's screen on until you have saved. Leaving the tab stops the run and discards the calibration.

### 1. Start

Select *Kitchen scale*, put the jug under the steam wand and click *Start calibration*.

![Start of the kitchen scale calibration](../../assets/images/pump-calibration/start.png)

### 2. Set the steam valve at 1 bar

Click *Start run* and open the steam valve. The panel tells you which way to turn it.

![Set-up run with the valve too far closed](../../assets/images/pump-calibration/turn-valve.png)

When the panel turns green, leave the valve there until the run stops by itself. The run lasts at most 60 seconds; if it ends before the panel has turned green, start it again.

![Set-up run with the valve in the right place](../../assets/images/pump-calibration/set-up.png)

### 3. Weigh two runs

1. Empty the jug, tare the scale with it, and put the jug back under the wand.
2. Click *Start run*. The machine builds the pressure, pumps for 30 seconds and stops. The flow can be lower than in the set-up run.
3. Weigh the jug, enter the grams and click *Next*.
4. Do the same for the 60 second run.

*Repeat run* discards the weight and takes you back to the start of that run.

Don't touch the steam valve between the two runs. If you did, empty the jug, click *Repeat run*, then *Repeat set-up*.

![Measuring run](../../assets/images/pump-calibration/measuring.png)

![Entering the weight](../../assets/images/pump-calibration/weight.png)

### 4. Repeat at 9 bar

Empty the jug. Steps 2 and 3 follow at 9 bar, with the valve further closed than at 1 bar.

### 5. Save

The last screen shows the flow before and after the calibration. Click *Save to machine*, then close the steam valve.

![Result of the calibration](../../assets/images/pump-calibration/result.png)

## With a Bluetooth scale

1. Connect the scale to GaggiMate and fill the water tank.
2. Put the scale with a cup under the steam wand. Open the steam valve a little.
3. Select *Bluetooth scale* and click *Start calibration*.
4. Turn the valve until the pressure holds 1 bar, later 9 bar. Keep it steady during the *Measure* phases, 10 seconds each.
5. The run ends by itself after 40 to 80 seconds. Click *Save to machine*, then close the steam valve.

## If something goes wrong

| Message | What to do |
| --- | --- |
| *Open the valve a little* or *Close the valve a little* does not go away | Keep turning in that direction, a little at a time. |
| *Check the weight: the machine estimates … ml* | Correct the weight. Tare the scale with the empty jug. |
| *The 60 s run must weigh more than the 30 s run* | Correct the weight, or click *Back* to correct the one of the 30 second run. |
| *The factor at … bar is …, outside the plausible range* | Correct the weights. If the valve was moved between the two runs, click *Repeat set-up*. |
| *Another process is running on the machine* | Wait until it ends, or stop it. |
| *Leave Steam mode first* | Switch the machine to Brew or Standby. |
| *The current coefficients … are a polynomial model* | *Pump Flow Coefficients* on the *Machine* tab has four values, and the calibration works with two. Enter the default `10.205,5.521` and save. |
