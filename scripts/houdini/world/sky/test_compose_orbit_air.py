"""CPU checks for the W001 orbital aerial composite."""
import math
import unittest

import numpy as np

from compose_orbit_air import (
    RELIGHT_GAIN_CAP, RELIGHT_SAMPLES, atmosphere_for, march, project_ray, sphere_segment,
    surface_gain, terrain_gain,
)
from spectra import spectrum_to_rec709


class CameraRays(unittest.TestCase):
    def test_camera_distance_is_not_off_axis_range(self):
        ray, cosine = project_ray(0.6, 0.0, np.eye(3))
        np.testing.assert_allclose(np.linalg.norm(ray), 1.0)
        self.assertLess(cosine, 1.0)
        self.assertAlmostEqual(10.0 / cosine * -ray[2], 10.0)

    def test_orbit_entry_exit_and_ground(self):
        eye = np.array([0.0, 0.0, 20.0])
        down = np.array([0.0, 0.0, -1.0])
        self.assertEqual(sphere_segment(eye, down, 11.0), (9.0, 31.0))
        self.assertEqual(sphere_segment(eye, down, 10.0), (10.0, 30.0))
        self.assertEqual(sphere_segment(eye, -down, 11.0), (0.0, 0.0))
        self.assertEqual(sphere_segment(eye, np.array([1.0, 0.0, 0.0]), 11.0), (0.0, 0.0))


class AirTransport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.air, cls.bands, cls.geo, cls.table, cls.rgb, cls.e0 = atmosphere_for({"aod550": 0.12})

    def test_vertical_transmittance_against_analytic_columns(self):
        eye = np.array([0.0, self.air.top, 0.0])
        down = np.array([0.0, -1.0, 0.0])
        sun = np.array([-eye / self.air.top])
        r, d, a, o = self.rgb[:, :4].T
        h = self.air.top - self.air.radius
        expected = np.exp(-(r * self.air.h_r * -math.expm1(-h / self.air.h_r)
                            + (d+a) * self.air.h_d * -math.expm1(-h / self.air.h_d)
                            + o * self.air.o_half))
        scatter, transmission = march(eye, down, 0.0, h, True, 96, sun, self.e0[:1],
                                      self.bands, self.geo, self.table, self.rgb)
        np.testing.assert_allclose(transmission, expected, rtol=0, atol=0.0003)
        np.testing.assert_array_equal(scatter, 0)

    def test_tangent_transmittance_against_dense_quadrature(self):
        ray = np.array([1.0, 0.0, 0.0])
        sun = np.array([[0.0, 1.0, 0.0]])
        for altitude in (1e3, 5e3, 10e3, 20e3, 40e3):
            impact = self.air.radius + altitude
            eye = np.array([0.0, impact, 0.0])
            length = math.sqrt(self.air.top**2 - impact**2)
            distance = np.linspace(0.0, length, 50_001)
            h = np.sqrt(impact**2 + distance**2) - self.air.radius
            r, d, a, o = self.rgb[:, :4].T
            tau = (r * np.trapezoid(np.exp(-h/self.air.h_r), distance)
                   + (d+a) * np.trapezoid(np.exp(-h/self.air.h_d), distance)
                   + o * np.trapezoid(np.maximum(0, 1 - np.abs(h-self.air.o_peak)/self.air.o_half), distance))
            expected = np.exp(-2 * tau)
            _, half = march(eye, ray, 0.0, length, False, 96, sun, self.e0[:1],
                            self.bands, self.geo, self.table, self.rgb)
            np.testing.assert_allclose(half**2, expected, rtol=0, atol=0.0003)

    def test_diffuse_gain_keeps_dark_pixels_and_bounds_daylight(self):
        suns = np.array([[0.0, 1.0, 0.0], [0.0, 1.0, 0.0]])
        lamps = np.ones((2, 3))
        solar = np.broadcast_to([2.0, 3.0, 8.0], (2, RELIGHT_SAMPLES, 3)).copy()
        np.testing.assert_array_equal(surface_gain(-suns[0], suns, solar, lamps), [1, 1, 1])
        np.testing.assert_array_equal(surface_gain(suns[0], suns, solar, lamps), [2, 3, RELIGHT_GAIN_CAP])

    def test_terrain_transfer_against_analytic_incident_air_mass(self):
        zenith = np.array([0.0, 1.0, 0.0])
        position = zenith * self.air.radius
        lamp = np.array([[60000.0, 50000.0, 30000.0]])
        upper = self.air.top - self.air.radius
        r, d, a, o = self.bands[:, :4].T
        tau = (r * self.air.h_r * -math.expm1(-upper / self.air.h_r)
               + (d + a) * self.air.h_d * -math.expm1(-upper / self.air.h_d)
               + o * self.air.o_half)
        weights = spectrum_to_rec709(np.eye(len(self.air.nm)), self.air.nm)
        expected = self.e0[0] * np.exp(-tau) @ weights / lamp[0]
        measured = terrain_gain(position, zenith, zenith[None, :], self.e0[:1], self.bands,
                                self.geo, self.table, weights, lamp)
        np.testing.assert_allclose(measured, expected, atol=0.0001, rtol=0)

    def test_terrain_transfer_extinguishes_datum_eclipse_and_backfaces(self):
        sun = np.array([[0.0, 1.0, 0.0]])
        lamp = np.ones((1, 3))
        weights = spectrum_to_rec709(np.eye(len(self.air.nm)), self.air.nm)
        for location, normal in [(-sun[0], sun[0]), (sun[0], -sun[0])]:
            measured = terrain_gain(location * self.air.radius, normal, sun, self.e0[:1],
                                    self.bands, self.geo, self.table, weights, lamp)
            np.testing.assert_array_equal(measured, 0.0)


if __name__ == "__main__":
    unittest.main()
