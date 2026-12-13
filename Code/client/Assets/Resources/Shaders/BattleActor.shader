Shader "Crown of Dynasties/Battle Actor"
{
    Properties
    {
        _Color ("Color", Color) = (1, 1, 1, 1)
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" }
        Pass
        {
            CGPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "UnityCG.cginc"

            half4 _Color;

            struct Varyings
            {
                float4 position : SV_POSITION;
                half3 light : TEXCOORD0;
            };

            Varyings Vert(appdata_base input)
            {
                Varyings output;
                output.position = UnityObjectToClipPos(input.vertex);
                half facing = saturate(dot(UnityObjectToWorldNormal(input.normal), normalize(half3(-0.5, 0.8, -0.5))));
                output.light = half3(0.50, 0.53, 0.55) + half3(0.61, 0.48, 0.34) * facing;
                return output;
            }

            half4 Frag(Varyings input) : SV_Target
            {
                return half4(_Color.rgb * input.light, 1);
            }
            ENDCG
        }
    }
}
