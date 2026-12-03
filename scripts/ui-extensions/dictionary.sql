-- Dictionary of the Defined Processes migrated to module files (ETC-86): process, owner module and the Classic
-- function names of the process and its parameters. Read-only. Usage:
--   psql -At -d <database> -f dictionary.sql > dictionary.json
select json_agg(row_to_json(t))
from (
  select p.obuiapp_process_id as id, p.name, m.javapackage as module,
         p.on_load_function as "loadFunction", p.clientsidevalidation as "clientSideValidation",
         p.on_refresh_function as "refreshFunction",
         (select json_agg(json_build_object('id', pa.obuiapp_parameter_id, 'name', pa.name,
                                            'onChangeFunction', pa.onchangefunction,
                                            'onGridLoadFunction', pa.ongridloadfunction) order by pa.seqno)
            from obuiapp_parameter pa
           where pa.obuiapp_process_id = p.obuiapp_process_id) as parameters
    from obuiapp_process p
    join ad_module m on m.ad_module_id = p.ad_module_id
   where p.obuiapp_process_id in (
     '60F1E2DEB1B544908CDD4CF99ACA80EB', '71E00A0E964E43AE81C5AFBCDCA5F87C', 'C044DDAA929E40D780C36154FBB968F7',
     '272C8D38EF3245BF882E623CE92AB4E7', '8DF818E471394C01A6546A4AB7F5E529', '33338B1F2C4F499EBA4F5547BE0B2A4E',
     'EB4C4053F3B94A17A08D1DD7E89CEB7E', '0D37A9F6109549DEB058373EF2DAEB6A', 'AB2EFCAABB7B4EC0A9B30CFB82963FB6',
     'FE3A8C134D41488DB3A69837BD54B56A', 'A2C19D0EF6594D14A64BC62E99A89CC3', 'C4265E27C8134096B49DFBF69369DFC6',
     'B5C942145F354ABEBC9F16235D80D776', '45ED6D0400FD42BEA9771C549A9AE8AB', '9BED7889E1034FE68BD85D5D16857320',
     'E68790A7B65F4D45AB35E2BAE34C1F39', '154CB4F9274A479CB38A285E16984539', 'CC73C4845CDC487395804946EACB225F',
     '86F0B1EBE2BC48E3ACF458768D14CC99', 'A5A9B914DEAF4C16B028C9D8A4F39A6F', 'B4A21A617AD64137BF8C9A6770F65AD2',
     'D37588FFC6264BED91FA7611DBFFC679', '56E951BB13A44AFBB642291081613E46', '636EF6F0F8B64E94A8247930569B98CA',
     'D8E8015B1478473799E47F84796C481C', '0661406A983B4D8EA611F8596F114D52', '20D69FFD251A481BA75F33538EDFCF76',
     'B57A0126F38B428F936FA2B52186EB97', 'DF7F70B82C514F639F06495E0B818A53', '9C260D0E9C054A6F88AFC8E3B23A0E9A',
     '99E532BA0306450A839F5DE238375238', 'C88AB6CBA1694000AFF5706A31B08AE1')
   order by m.javapackage, p.name
) t;
